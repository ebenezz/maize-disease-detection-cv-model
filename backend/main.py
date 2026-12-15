"""FastAPI application for Maize Leaf Doctor (Phase 1 + Phase 2)."""

import csv
import io
import json
import os
from collections import Counter
from contextlib import asynccontextmanager
from typing import Any

from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Response, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field

from . import config
from .auth import create_access_token, get_current_user, hash_password, require_roles, verify_password
from .db import (
    export_advice_to_json,
    get_db,
    init_db,
    serialize_advice_row,
    serialize_log_row,
    utc_now_iso,
)
from .inference import predictor


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db(hash_password)
    yield


app = FastAPI(
    title="Maize Leaf Doctor API",
    version="2.0.0",
    description="FastAPI + SQLite + TFLite backend with RBAC, Agronomist Review Queue, and Offline Sync.",
    lifespan=lifespan,
)

cors_origins = os.environ.get("MAIZE_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in cors_origins if origin.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class LoginRequest(BaseModel):
    email: str
    password: str


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=3, max_length=120)
    password: str = Field(min_length=6, max_length=128)


class AdminCreateUserRequest(RegisterRequest):
    role: str = Field(pattern="^(farmer|agronomist|super_admin)$")


class CreateLogRequest(BaseModel):
    disease: str
    confidence: float = Field(ge=0.0, le=1.0)
    is_uncertain: bool | None = None
    lat: float = Field(ge=-90.0, le=90.0)
    lng: float = Field(ge=-180.0, le=180.0)
    notes: str = Field(default="", max_length=500)
    image_data_url: str | None = None
    client_id: str | None = Field(default=None, max_length=128)
    timestamp: str | None = None


class SyncLogsRequest(BaseModel):
    items: list[CreateLogRequest]


class ReviewActionRequest(BaseModel):
    action: str = Field(pattern="^(verified|overridden)$")
    verified_label: str | None = None
    review_notes: str = Field(default="", max_length=500)


class AdviceUpdateRequest(BaseModel):
    display_name: str = Field(min_length=1, max_length=80)
    severity: str = Field(pattern="^(none|low|moderate|high)$")
    summary: str = Field(min_length=1, max_length=500)
    symptoms: list[str]
    treatment: list[str]


def _get_advice_map(conn) -> dict[str, Any]:
    rows = conn.execute("SELECT * FROM treatment_advice ORDER BY disease_key").fetchall()
    return {row["disease_key"]: serialize_advice_row(row) for row in rows}


def _insert_log_record(conn, user: dict[str, Any], body: CreateLogRequest) -> dict[str, Any]:
    if body.client_id:
        existing = conn.execute("SELECT * FROM scan_logs WHERE client_id = ?", (body.client_id,)).fetchone()
        if existing:
            return serialize_log_row(existing)

    is_uncertain = (
        body.is_uncertain
        if body.is_uncertain is not None
        else body.confidence < config.CONFIDENCE_THRESHOLD
    )
    review_status = "pending_review" if is_uncertain else "auto_accepted"
    timestamp = body.timestamp or utc_now_iso()

    cursor = conn.execute(
        """
        INSERT INTO scan_logs (
            user_id, farmer_name, disease, confidence, is_uncertain,
            lat, lng, notes, image_data_url, review_status, client_id, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            user["id"],
            user["name"],
            body.disease,
            float(body.confidence),
            int(is_uncertain),
            float(body.lat),
            float(body.lng),
            body.notes.strip(),
            body.image_data_url,
            review_status,
            body.client_id,
            timestamp,
        ),
    )
    created = conn.execute("SELECT * FROM scan_logs WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return serialize_log_row(created)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/auth/login")
def login(body: LoginRequest) -> dict[str, Any]:
    email = body.email.strip().lower()
    with get_db() as conn:
        row = conn.execute("SELECT * FROM users WHERE lower(email) = ?", (email,)).fetchone()

    if not row or not verify_password(body.password, row["password_hash"]):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")

    user = {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "role": row["role"],
        "created_at": row["created_at"],
    }
    return {"access_token": create_access_token(user), "token_type": "bearer", "user": user}


@app.post("/auth/register", status_code=status.HTTP_201_CREATED)
def register(body: RegisterRequest) -> dict[str, Any]:
    email = body.email.strip().lower()
    now = utc_now_iso()
    with get_db() as conn:
        existing = conn.execute("SELECT id FROM users WHERE lower(email) = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered")
        cursor = conn.execute(
            """
            INSERT INTO users (name, email, password_hash, role, created_at)
            VALUES (?, ?, ?, 'farmer', ?)
            """,
            (body.name.strip(), email, hash_password(body.password), now),
        )
        row = conn.execute(
            "SELECT id, name, email, role, created_at FROM users WHERE id = ?",
            (cursor.lastrowid,),
        ).fetchone()

    user = dict(row)
    return {"access_token": create_access_token(user), "token_type": "bearer", "user": user}


@app.get("/auth/me")
def me(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return user


@app.get("/admin/users")
def list_users(_admin: dict[str, Any] = Depends(require_roles("super_admin"))) -> list[dict[str, Any]]:
    with get_db() as conn:
        rows = conn.execute("SELECT id, name, email, role, created_at FROM users ORDER BY id").fetchall()
    return [dict(row) for row in rows]


@app.post("/admin/users", status_code=status.HTTP_201_CREATED)
def create_user(
    body: AdminCreateUserRequest,
    _admin: dict[str, Any] = Depends(require_roles("super_admin")),
) -> dict[str, Any]:
    email = body.email.strip().lower()
    now = utc_now_iso()
    with get_db() as conn:
        existing = conn.execute("SELECT id FROM users WHERE lower(email) = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered")
        cursor = conn.execute(
            """
            INSERT INTO users (name, email, password_hash, role, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (body.name.strip(), email, hash_password(body.password), body.role, now),
        )
        row = conn.execute(
            "SELECT id, name, email, role, created_at FROM users WHERE id = ?",
            (cursor.lastrowid,),
        ).fetchone()
    return dict(row)


@app.post("/predict")
async def predict(
    file: UploadFile = File(...),
    demo_override: str | None = Form(default=None),
    _user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded image is empty")

    try:
        result = predictor.predict(image_bytes, demo_override=demo_override)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid image file: {exc}") from exc

    with get_db() as conn:
        advice_map = _get_advice_map(conn)

    result["advice"] = advice_map.get(result["label"])
    return result


@app.get("/logs")
def list_logs(
    disease: str | None = Query(default=None),
    uncertain: bool | None = Query(default=None),
    review_status: str | None = Query(default=None),
    mine: bool = Query(default=False),
    user: dict[str, Any] = Depends(get_current_user),
) -> list[dict[str, Any]]:
    clauses: list[str] = []
    params: list[Any] = []

    if mine or user["role"] == "farmer":
        clauses.append("user_id = ?")
        params.append(user["id"])
    if disease and disease != "all":
        clauses.append("disease = ?")
        params.append(disease)
    if uncertain is not None:
        clauses.append("is_uncertain = ?")
        params.append(int(uncertain))
    if review_status and review_status != "all":
        clauses.append("review_status = ?")
        params.append(review_status)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with get_db() as conn:
        rows = conn.execute(
            f"SELECT * FROM scan_logs {where_sql} ORDER BY id DESC",
            params,
        ).fetchall()
    return [serialize_log_row(row) for row in rows]


@app.post("/logs", status_code=status.HTTP_201_CREATED)
def create_log(
    body: CreateLogRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with get_db() as conn:
        return _insert_log_record(conn, user, body)


@app.post("/logs/sync")
def sync_logs(
    body: SyncLogsRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    synced = []
    with get_db() as conn:
        for item in body.items:
            synced.append(_insert_log_record(conn, user, item))
    return {"synced_count": len(synced), "items": synced}


@app.delete("/logs/{log_id}")
def delete_log(
    log_id: int,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with get_db() as conn:
        row = conn.execute("SELECT id, user_id FROM scan_logs WHERE id = ?", (log_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Log not found")
        if user["role"] != "super_admin" and row["user_id"] != user["id"]:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not permitted to delete this log")
        conn.execute("DELETE FROM scan_logs WHERE id = ?", (log_id,))
    return {"deleted": log_id}


@app.delete("/logs")
def clear_logs(
    _admin: dict[str, Any] = Depends(require_roles("super_admin")),
) -> dict[str, str]:
    with get_db() as conn:
        conn.execute("DELETE FROM scan_logs")
    return {"status": "cleared"}


@app.get("/logs/export")
def export_logs(
    format: str = Query(default="csv", pattern="^(csv|json)$"),
    disease: str | None = Query(default=None),
    _user: dict[str, Any] = Depends(require_roles("agronomist", "super_admin")),
) -> Response:
    with get_db() as conn:
        if disease and disease != "all":
            rows = conn.execute("SELECT * FROM scan_logs WHERE disease = ? ORDER BY id DESC", (disease,)).fetchall()
        else:
            rows = conn.execute("SELECT * FROM scan_logs ORDER BY id DESC").fetchall()

    items = [{k: v for k, v in serialize_log_row(row).items() if k != "image_data_url"} for row in rows]

    if format == "json":
        return Response(
            content=json.dumps(items, indent=2),
            media_type="application/json",
            headers={"Content-Disposition": 'attachment; filename="maize_field_logs.json"'},
        )

    buf = io.StringIO()
    fieldnames = [
        "id",
        "farmer_name",
        "disease",
        "confidence_pct",
        "is_uncertain",
        "lat",
        "lng",
        "review_status",
        "verified_label",
        "reviewed_by",
        "notes",
        "review_notes",
        "timestamp",
    ]
    writer = csv.DictWriter(buf, fieldnames=fieldnames)
    writer.writeheader()
    for item in items:
        writer.writerow({key: item.get(key, "") for key in fieldnames})

    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="maize_field_logs.csv"'},
    )


@app.get("/review-queue")
def get_review_queue(
    status_filter: str = Query(default="pending_review", alias="status"),
    _user: dict[str, Any] = Depends(require_roles("agronomist", "super_admin")),
) -> list[dict[str, Any]]:
    with get_db() as conn:
        if status_filter == "all":
            rows = conn.execute("SELECT * FROM scan_logs ORDER BY id DESC").fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM scan_logs WHERE review_status = ? ORDER BY id DESC",
                (status_filter,),
            ).fetchall()
    return [serialize_log_row(row) for row in rows]


@app.put("/review-queue/{log_id}")
def review_scan(
    log_id: int,
    body: ReviewActionRequest,
    reviewer: dict[str, Any] = Depends(require_roles("agronomist", "super_admin")),
) -> dict[str, Any]:
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM scan_logs WHERE id = ?", (log_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan log not found")

        if body.action == "overridden" and not body.verified_label:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="verified_label is required when overriding a scan",
            )

        final_label = body.verified_label or existing["disease"]
        now = utc_now_iso()
        conn.execute(
            """
            UPDATE scan_logs
            SET review_status = ?,
                verified_label = ?,
                reviewed_by = ?,
                reviewed_at = ?,
                review_notes = ?
            WHERE id = ?
            """,
            (body.action, final_label, reviewer["name"], now, body.review_notes.strip(), log_id),
        )
        updated = conn.execute("SELECT * FROM scan_logs WHERE id = ?", (log_id,)).fetchone()
    return serialize_log_row(updated)


@app.get("/advice")
def get_advice() -> dict[str, Any]:
    with get_db() as conn:
        return _get_advice_map(conn)


@app.put("/advice/{disease_key}")
def update_advice(
    disease_key: str,
    body: AdviceUpdateRequest,
    _admin: dict[str, Any] = Depends(require_roles("super_admin")),
) -> dict[str, Any]:
    now = utc_now_iso()
    with get_db() as conn:
        existing = conn.execute(
            "SELECT disease_key FROM treatment_advice WHERE disease_key = ?",
            (disease_key,),
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Disease advice entry not found")

        conn.execute(
            """
            UPDATE treatment_advice
            SET display_name = ?,
                severity = ?,
                summary = ?,
                symptoms_json = ?,
                treatment_json = ?,
                updated_at = ?
            WHERE disease_key = ?
            """,
            (
                body.display_name.strip(),
                body.severity,
                body.summary.strip(),
                json.dumps([item.strip() for item in body.symptoms if item.strip()], ensure_ascii=False),
                json.dumps([item.strip() for item in body.treatment if item.strip()], ensure_ascii=False),
                now,
                disease_key,
            ),
        )
        export_advice_to_json(conn)
        row = conn.execute(
            "SELECT * FROM treatment_advice WHERE disease_key = ?",
            (disease_key,),
        ).fetchone()
    return serialize_advice_row(row)


@app.get("/analytics")
def get_analytics(
    _user: dict[str, Any] = Depends(require_roles("agronomist", "super_admin")),
) -> dict[str, Any]:
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM scan_logs").fetchall()

    total_scans = len(rows)
    healthy_count = 0
    diseased_count = 0
    uncertain_count = 0
    pending_review_count = 0
    disease_counts: Counter[str] = Counter()

    for row in rows:
        effective_label = row["verified_label"] or row["disease"]
        disease_counts[effective_label] += 1
        if effective_label == "Healthy":
            healthy_count += 1
        else:
            diseased_count += 1
        if row["is_uncertain"]:
            uncertain_count += 1
        if row["review_status"] == "pending_review":
            pending_review_count += 1

    most_common_disease = disease_counts.most_common(1)[0][0] if disease_counts else None
    return {
        "total_scans": total_scans,
        "healthy_count": healthy_count,
        "diseased_count": diseased_count,
        "uncertain_count": uncertain_count,
        "pending_review_count": pending_review_count,
        "most_common_disease": most_common_disease,
        "by_disease": dict(disease_counts),
    }


@app.get("/model-info")
def get_model_info(
    _user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    return predictor.get_model_info()


@app.get("/model-info/confusion-matrix")
def get_confusion_matrix(
    _user: dict[str, Any] = Depends(get_current_user),
) -> FileResponse:
    if not config.CONFUSION_MATRIX_PATH.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Confusion matrix not generated yet")
    return FileResponse(str(config.CONFUSION_MATRIX_PATH), media_type="image/png")
