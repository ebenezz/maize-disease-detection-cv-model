"""FastAPI application for Maize Leaf Doctor (Phase 1 + Phase 2)."""

import asyncio
import base64
import csv
import io
import json
import os
import secrets
import zipfile
from collections import Counter
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Any

import httpx
from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Response, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field

from . import config
from .auth import create_access_token, get_current_user, hash_password, require_roles, verify_password
from .db import (
    create_notification,
    export_advice_to_json,
    get_db,
    get_setting,
    init_db,
    record_audit,
    serialize_advice_row,
    serialize_log_row,
    set_setting,
    utc_now_iso,
)
from .inference import predictor
from .mailer import is_smtp_configured, send_email, send_email_async
from .storage import upload_leaf_image_if_configured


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


class AdminUpdateUserRequest(BaseModel):
    role: str | None = Field(default=None, pattern="^(farmer|agronomist|super_admin)$")
    is_active: bool | None = None


class AdminResetPasswordRequest(BaseModel):
    new_password: str = Field(min_length=6, max_length=128)


class ModelSettingsRequest(BaseModel):
    confidence_threshold: float = Field(ge=0.3, le=0.95)


class SupportMessageRequest(BaseModel):
    kind: str = Field(pattern="^(issue|feedback)$")
    subject: str = Field(min_length=2, max_length=120)
    message: str = Field(min_length=3, max_length=1000)


class TranslateBatchRequest(BaseModel):
    texts: list[str] = Field(min_length=1, max_length=50)
    target_lang: str = Field(pattern="^(en|am|om)$")
    source_lang: str = Field(default="auto", max_length=10)


class TtsRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    lang: str = Field(pattern="^(en|am|om)$")


class ProfileUpdateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=6, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(min_length=3, max_length=120)


class ResetPasswordRequest(BaseModel):
    email: str = Field(min_length=3, max_length=120)
    reset_code: str = Field(min_length=4, max_length=16)
    new_password: str = Field(min_length=6, max_length=128)


class CreateLogRequest(BaseModel):
    disease: str
    confidence: float = Field(ge=0.0, le=1.0)
    is_uncertain: bool | None = None
    lat: float = Field(ge=-90.0, le=90.0)
    lng: float = Field(ge=-180.0, le=180.0)
    plot_name: str = Field(default="", max_length=80)
    notes: str = Field(default="", max_length=500)
    image_data_url: str | None = None
    client_id: str | None = Field(default=None, max_length=128)
    timestamp: str | None = None


class SyncLogsRequest(BaseModel):
    items: list[CreateLogRequest]


class ReviewActionRequest(BaseModel):
    action: str = Field(pattern="^(verified|overridden|retake_requested)$")
    verified_label: str | None = None
    review_notes: str = Field(default="", max_length=500)
    review_urgency: str = Field(default="monitor", pattern="^(monitor|action_needed|urgent)$")


class AdvisoryBroadcastRequest(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    message: str = Field(min_length=3, max_length=1000)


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

    threshold = float(get_setting(conn, "confidence_threshold", str(config.CONFIDENCE_THRESHOLD)))
    is_uncertain = (
        body.is_uncertain
        if body.is_uncertain is not None
        else body.confidence < threshold
    )
    review_status = "pending_review" if is_uncertain else "auto_accepted"
    timestamp = body.timestamp or utc_now_iso()
    stored_image_url = upload_leaf_image_if_configured(body.image_data_url, body.client_id)

    cursor = conn.execute(
        """
        INSERT INTO scan_logs (
            user_id, farmer_name, disease, confidence, is_uncertain,
            lat, lng, plot_name, notes, image_data_url, review_status, client_id, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            user["id"],
            user["name"],
            body.disease,
            float(body.confidence),
            int(is_uncertain),
            float(body.lat),
            float(body.lng),
            body.plot_name.strip(),
            body.notes.strip(),
            stored_image_url,
            review_status,
            body.client_id,
            timestamp,
        ),
    )
    created = conn.execute("SELECT * FROM scan_logs WHERE id = ?", (cursor.lastrowid,)).fetchone()
    if is_uncertain:
        agronomists = conn.execute("SELECT id FROM users WHERE role = 'agronomist' AND is_active = 1").fetchall()
        for agro in agronomists:
            create_notification(
                conn,
                agro["id"],
                "New Scan Needs Review",
                f"{user['name']} logged an uncertain {body.disease} scan ({round(body.confidence * 100, 1)}%).",
                "/agronomist",
            )
    return serialize_log_row(created)


@app.get("/health")
def health_check() -> dict[str, str]:
    db_mode = (
        "supabase_postgres"
        if config.DATABASE_URL.startswith(("postgres://", "postgresql://"))
        else "sqlite"
    )
    storage_mode = (
        "supabase_storage"
        if config.SUPABASE_URL and config.SUPABASE_SERVICE_ROLE_KEY
        else "inline_base64"
    )
    email_mode = "smtp_configured" if is_smtp_configured() else "demo_only"
    return {
        "status": "ok",
        "database": db_mode,
        "storage": storage_mode,
        "email": email_mode,
    }


@app.post("/auth/login")
def login(body: LoginRequest) -> dict[str, Any]:
    email = body.email.strip().lower()
    with get_db() as conn:
        row = conn.execute("SELECT * FROM users WHERE lower(email) = ?", (email,)).fetchone()

    if not row or not verify_password(body.password, row["password_hash"]):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    if not row["is_active"]:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is deactivated. Contact an administrator.")

    user = {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "role": row["role"],
        "is_active": bool(row["is_active"]),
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
            "SELECT id, name, email, role, is_active, created_at FROM users WHERE id = ?",
            (cursor.lastrowid,),
        ).fetchone()

    user = dict(row)
    user["is_active"] = bool(user["is_active"])
    return {"access_token": create_access_token(user), "token_type": "bearer", "user": user}


@app.get("/auth/me")
def me(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    return user


@app.patch("/auth/profile")
def update_profile(
    body: ProfileUpdateRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    clean_name = body.name.strip()
    with get_db() as conn:
        conn.execute("UPDATE users SET name = ? WHERE id = ?", (clean_name, user["id"]))
        conn.execute("UPDATE scan_logs SET farmer_name = ? WHERE user_id = ?", (clean_name, user["id"]))
        row = conn.execute(
            "SELECT id, name, email, role, is_active, created_at FROM users WHERE id = ?",
            (user["id"],),
        ).fetchone()
    updated = dict(row)
    updated["is_active"] = bool(updated["is_active"])
    return {"access_token": create_access_token(updated), "token_type": "bearer", "user": updated}


@app.post("/auth/change-password")
def change_password(
    body: ChangePasswordRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    with get_db() as conn:
        row = conn.execute("SELECT password_hash FROM users WHERE id = ?", (user["id"],)).fetchone()
        if not row or not verify_password(body.current_password, row["password_hash"]):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")
        conn.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            (hash_password(body.new_password), user["id"]),
        )
    return {"status": "password_updated"}


@app.post("/auth/forgot-password")
def forgot_password(body: ForgotPasswordRequest) -> dict[str, Any]:
    email = body.email.strip().lower()
    now = datetime.now(timezone.utc)
    expires_at = (now + timedelta(minutes=15)).isoformat()
    code = f"{secrets.randbelow(900000) + 100000}"

    with get_db() as conn:
        user_row = conn.execute("SELECT id FROM users WHERE lower(email) = ?", (email,)).fetchone()
        if not user_row:
            return {
                "message": "If an account with that email exists, a reset code has been generated.",
                "demo_reset_code": None,
            }
        conn.execute("UPDATE password_resets SET used = 1 WHERE lower(email) = ? AND used = 0", (email,))
        conn.execute(
            """
            INSERT INTO password_resets (email, reset_code, expires_at, used, created_at)
            VALUES (?, ?, ?, 0, ?)
            """,
            (email, code, expires_at, now.isoformat()),
        )

    sent = send_email(
        email,
        "Maize Leaf Doctor — Password Reset Code",
        f"Your 6-digit password reset code is: {code}\n\nThis code expires in 15 minutes.",
        (
            "<p>Your 6-digit password reset code is:</p>"
            f"<h2 style='letter-spacing:4px;color:#1b4332'>{code}</h2>"
            "<p>This code expires in 15 minutes.</p>"
        ),
    )
    if sent:
        return {
            "message": "Reset code sent to your email address (valid for 15 minutes).",
            "demo_reset_code": None,
        }

    return {
        "message": "Reset code generated (valid for 15 minutes). Demo mode displays the code directly.",
        "demo_reset_code": code,
    }


@app.post("/auth/reset-password")
def reset_password(body: ResetPasswordRequest) -> dict[str, str]:
    email = body.email.strip().lower()
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_db() as conn:
        reset_row = conn.execute(
            """
            SELECT id, expires_at FROM password_resets
            WHERE lower(email) = ? AND reset_code = ? AND used = 0
            ORDER BY id DESC LIMIT 1
            """,
            (email, body.reset_code.strip()),
        ).fetchone()
        if not reset_row or reset_row["expires_at"] < now_iso:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset code")

        user_row = conn.execute("SELECT id FROM users WHERE lower(email) = ?", (email,)).fetchone()
        if not user_row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")

        conn.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            (hash_password(body.new_password), user_row["id"]),
        )
        conn.execute("UPDATE password_resets SET used = 1 WHERE id = ?", (reset_row["id"],))
    return {"status": "password_reset"}


@app.get("/admin/users")
def list_users(_admin: dict[str, Any] = Depends(require_roles("super_admin"))) -> list[dict[str, Any]]:
    with get_db() as conn:
        rows = conn.execute("SELECT id, name, email, role, is_active, created_at FROM users ORDER BY id").fetchall()
    return [{**dict(row), "is_active": bool(row["is_active"])} for row in rows]


@app.post("/admin/users", status_code=status.HTTP_201_CREATED)
def create_user(
    body: AdminCreateUserRequest,
    admin: dict[str, Any] = Depends(require_roles("super_admin")),
) -> dict[str, Any]:
    email = body.email.strip().lower()
    now = utc_now_iso()
    with get_db() as conn:
        existing = conn.execute("SELECT id FROM users WHERE lower(email) = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered")
        cursor = conn.execute(
            """
            INSERT INTO users (name, email, password_hash, role, is_active, created_at)
            VALUES (?, ?, ?, ?, 1, ?)
            """,
            (body.name.strip(), email, hash_password(body.password), body.role, now),
        )
        row = conn.execute(
            "SELECT id, name, email, role, is_active, created_at FROM users WHERE id = ?",
            (cursor.lastrowid,),
        ).fetchone()
        record_audit(conn, admin, "create_user", email, f"role={body.role}")
    return {**dict(row), "is_active": bool(row["is_active"])}


@app.patch("/admin/users/{user_id}")
def update_user(
    user_id: int,
    body: AdminUpdateUserRequest,
    admin: dict[str, Any] = Depends(require_roles("super_admin")),
) -> dict[str, Any]:
    if user_id == admin["id"] and body.is_active is False:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot deactivate your own account")
    if user_id == admin["id"] and body.role and body.role != "super_admin":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot demote your own admin role")

    with get_db() as conn:
        existing = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
        new_role = body.role if body.role is not None else existing["role"]
        new_active = int(body.is_active) if body.is_active is not None else existing["is_active"]
        conn.execute(
            "UPDATE users SET role = ?, is_active = ? WHERE id = ?",
            (new_role, new_active, user_id),
        )
        row = conn.execute(
            "SELECT id, name, email, role, is_active, created_at FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        record_audit(
            conn,
            admin,
            "update_user",
            existing["email"],
            f"role={new_role}, active={bool(new_active)}",
        )
    return {**dict(row), "is_active": bool(row["is_active"])}


@app.post("/admin/users/{user_id}/reset-password")
def admin_reset_password(
    user_id: int,
    body: AdminResetPasswordRequest,
    admin: dict[str, Any] = Depends(require_roles("super_admin")),
) -> dict[str, str]:
    with get_db() as conn:
        existing = conn.execute("SELECT email FROM users WHERE id = ?", (user_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
        conn.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?",
            (hash_password(body.new_password), user_id),
        )
        record_audit(conn, admin, "reset_user_password", existing["email"], "Password reset by Super Admin")
    return {"status": "password_reset"}


@app.delete("/admin/users/{user_id}")
def delete_user(
    user_id: int,
    admin: dict[str, Any] = Depends(require_roles("super_admin")),
) -> dict[str, Any]:
    if user_id == admin["id"]:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot delete your own account")
    with get_db() as conn:
        existing = conn.execute("SELECT id, email FROM users WHERE id = ?", (user_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
        conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
        record_audit(conn, admin, "delete_user", existing["email"], f"user_id={user_id}")
    return {"deleted": user_id}


@app.get("/admin/audit")
def list_audit_logs(
    action: str | None = Query(default=None),
    search: str | None = Query(default=None),
    _admin: dict[str, Any] = Depends(require_roles("super_admin")),
) -> list[dict[str, Any]]:
    clauses: list[str] = []
    params: list[Any] = []
    if action and action != "all":
        clauses.append("action = ?")
        params.append(action)
    if search and search.strip():
        like = f"%{search.strip()}%"
        clauses.append("(actor_name LIKE ? OR target LIKE ? OR details LIKE ?)")
        params.extend([like, like, like])
    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with get_db() as conn:
        rows = conn.execute(
            f"SELECT * FROM audit_logs {where_sql} ORDER BY id DESC LIMIT 200",
            params,
        ).fetchall()
    return [dict(row) for row in rows]


@app.put("/admin/model-settings")
def update_model_settings(
    body: ModelSettingsRequest,
    admin: dict[str, Any] = Depends(require_roles("super_admin")),
) -> dict[str, Any]:
    rounded = round(float(body.confidence_threshold), 2)
    with get_db() as conn:
        set_setting(conn, "confidence_threshold", str(rounded))
        record_audit(conn, admin, "update_model_settings", "confidence_threshold", f"{int(rounded * 100)}%")
    return predictor.get_model_info(threshold_override=rounded)


@app.get("/admin/retraining-export")
def export_retraining_bundle(
    admin: dict[str, Any] = Depends(require_roles("super_admin")),
) -> StreamingResponse:
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT * FROM scan_logs
            WHERE review_status IN ('verified', 'overridden')
            ORDER BY id DESC
            """
        ).fetchall()
        record_audit(conn, admin, "export_retraining_bundle", "scan_logs", f"count={len(rows)}")

    buf = io.BytesIO()
    manifest: list[dict[str, Any]] = []
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for row in rows:
            label = (row["verified_label"] or row["disease"]).strip()
            folder = label.replace(" ", "_")
            filename = None
            data_url = row["image_data_url"]
            if data_url and "," in data_url:
                try:
                    raw_bytes = base64.b64decode(data_url.split(",", 1)[1])
                    filename = f"{folder}/scan_{row['id']}.jpg"
                    zf.writestr(filename, raw_bytes)
                except Exception:
                    filename = None
            manifest.append(
                {
                    "id": row["id"],
                    "original_prediction": row["disease"],
                    "verified_label": label,
                    "confidence": float(row["confidence"]),
                    "review_status": row["review_status"],
                    "reviewed_by": row["reviewed_by"],
                    "review_notes": row["review_notes"] or "",
                    "image_file": filename,
                    "timestamp": row["timestamp"],
                }
            )
        zf.writestr("manifest.json", json.dumps(manifest, indent=2))

    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/zip",
        headers={"Content-Disposition": 'attachment; filename="maize_verified_dataset.zip"'},
    )


async def _run_prediction(file: UploadFile, demo_override: str | None) -> dict[str, Any]:
    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded image is empty")

    with get_db() as conn:
        threshold = float(get_setting(conn, "confidence_threshold", str(config.CONFIDENCE_THRESHOLD)))
        advice_map = _get_advice_map(conn)

    try:
        result = predictor.predict(image_bytes, demo_override=demo_override, threshold_override=threshold)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid image file: {exc}") from exc

    result["advice"] = advice_map.get(result["label"]) if result.get("is_valid_leaf", True) else None
    return result


@app.post("/predict")
async def predict(
    file: UploadFile = File(...),
    demo_override: str | None = Form(default=None),
    _user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    return await _run_prediction(file, demo_override)


@app.post("/predict/guest")
async def predict_guest(
    file: UploadFile = File(...),
    demo_override: str | None = Form(default=None),
) -> dict[str, Any]:
    """Stateless leaf screening for unauthenticated guest users (no data stored)."""
    return await _run_prediction(file, demo_override)


@app.get("/logs")
def list_logs(
    disease: str | None = Query(default=None),
    uncertain: bool | None = Query(default=None),
    review_status: str | None = Query(default=None),
    plot_name: str | None = Query(default=None),
    search: str | None = Query(default=None),
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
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
    if plot_name and plot_name != "all":
        clauses.append("plot_name = ?")
        params.append(plot_name)
    if search and search.strip():
        like = f"%{search.strip()}%"
        clauses.append("(farmer_name LIKE ? OR notes LIKE ? OR disease LIKE ? OR plot_name LIKE ?)")
        params.extend([like, like, like, like])
    if start_date and start_date.strip():
        clauses.append("substr(timestamp, 1, 10) >= ?")
        params.append(start_date.strip())
    if end_date and end_date.strip():
        clauses.append("substr(timestamp, 1, 10) <= ?")
        params.append(end_date.strip())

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
        if user["role"] == "super_admin":
            record_audit(conn, user, "delete_log", f"scan#{log_id}", "Deleted field scan log")
    return {"deleted": log_id}


@app.delete("/logs")
def clear_logs(
    admin: dict[str, Any] = Depends(require_roles("super_admin")),
) -> dict[str, str]:
    with get_db() as conn:
        conn.execute("DELETE FROM scan_logs")
        record_audit(conn, admin, "clear_logs", "scan_logs", "Cleared all scan logs")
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
        "plot_name",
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

        final_label = None if body.action == "retake_requested" else (body.verified_label or existing["disease"])
        now = utc_now_iso()
        conn.execute(
            """
            UPDATE scan_logs
            SET review_status = ?,
                verified_label = ?,
                reviewed_by = ?,
                reviewed_at = ?,
                review_notes = ?,
                review_urgency = ?
            WHERE id = ?
            """,
            (
                body.action,
                final_label,
                reviewer["name"],
                now,
                body.review_notes.strip(),
                body.review_urgency,
                log_id,
            ),
        )
        updated = conn.execute("SELECT * FROM scan_logs WHERE id = ?", (log_id,)).fetchone()
        if existing["user_id"]:
            farmer_row = conn.execute("SELECT email FROM users WHERE id = ?", (existing["user_id"],)).fetchone()
            if body.action == "retake_requested":
                notif_title = f"Photo Retake Requested (Scan #{log_id})"
                notif_msg = body.review_notes.strip() or f"{reviewer['name']} requested a clearer photo in better daylight."
            else:
                urgency_label = body.review_urgency.replace("_", " ").upper()
                notif_title = f"Agronomist Review ({urgency_label})"
                notif_msg = f"{reviewer['name']} marked Scan #{log_id} as {final_label}."
                if body.review_notes.strip():
                    notif_msg = f"{notif_msg} Note: {body.review_notes.strip()}"
            create_notification(
                conn,
                existing["user_id"],
                notif_title,
                notif_msg,
                "/farmer/history",
            )
            if farmer_row and farmer_row["email"]:
                send_email_async(
                    farmer_row["email"],
                    f"Maize Leaf Doctor — {notif_title}",
                    notif_msg,
                )
    return serialize_log_row(updated)


@app.post("/agronomist/advisory", status_code=status.HTTP_201_CREATED)
def broadcast_field_advisory(
    body: AdvisoryBroadcastRequest,
    reviewer: dict[str, Any] = Depends(require_roles("agronomist", "super_admin")),
) -> dict[str, Any]:
    with get_db() as conn:
        farmers = conn.execute("SELECT id, email FROM users WHERE role = 'farmer' AND is_active = 1").fetchall()
        title = f"Field Advisory: {body.title.strip()}"
        message = f"{body.message.strip()} — {reviewer['name']}"
        for farmer in farmers:
            create_notification(
                conn,
                farmer["id"],
                title,
                message,
                "/farmer/guide",
            )
        farmer_emails = [f["email"] for f in farmers if f["email"]]
    if farmer_emails:
        send_email_async(farmer_emails, f"Maize Leaf Doctor — {title}", message)
    return {"sent_count": len(farmers)}


@app.get("/advice")
def get_advice() -> dict[str, Any]:
    with get_db() as conn:
        return _get_advice_map(conn)


@app.put("/advice/{disease_key}")
def update_advice(
    disease_key: str,
    body: AdviceUpdateRequest,
    admin: dict[str, Any] = Depends(require_roles("super_admin")),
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
        record_audit(conn, admin, "update_advice", disease_key, f"severity={body.severity}")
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
    review_counts: Counter[str] = Counter()
    day_totals: Counter[str] = Counter()
    day_diseased: Counter[str] = Counter()
    misclass_counts: Counter[tuple[str, str]] = Counter()

    for row in rows:
        effective_label = row["verified_label"] or row["disease"]
        disease_counts[effective_label] += 1
        review_counts[row["review_status"]] += 1
        if row["review_status"] == "overridden" and row["verified_label"] and row["verified_label"] != row["disease"]:
            misclass_counts[(row["disease"], row["verified_label"])] += 1
        day_key = (row["timestamp"] or "")[:10]
        if day_key:
            day_totals[day_key] += 1
            if effective_label != "Healthy":
                day_diseased[day_key] += 1
        if effective_label == "Healthy":
            healthy_count += 1
        else:
            diseased_count += 1
        if row["is_uncertain"]:
            uncertain_count += 1
        if row["review_status"] == "pending_review":
            pending_review_count += 1

    verified_count = review_counts.get("verified", 0)
    overridden_count = review_counts.get("overridden", 0)
    reviewed_total = verified_count + overridden_count
    ai_agreement_pct = round((verified_count / reviewed_total) * 100, 1) if reviewed_total > 0 else 100.0
    misclassifications = [
        {"predicted": pred, "actual": actual, "count": count}
        for (pred, actual), count in misclass_counts.most_common(10)
    ]

    most_common_disease = disease_counts.most_common(1)[0][0] if disease_counts else None
    outbreak_alerts = []
    if total_scans >= 3:
        for disease_name, count in disease_counts.items():
            if disease_name == "Healthy":
                continue
            pct = round((count / total_scans) * 100, 1)
            if pct >= 35.0:
                outbreak_alerts.append({"disease": disease_name, "count": count, "percentage": pct})

    by_day = [
        {"date": day, "total": day_totals[day], "diseased": day_diseased[day]}
        for day in sorted(day_totals.keys())[-14:]
    ]
    return {
        "total_scans": total_scans,
        "healthy_count": healthy_count,
        "diseased_count": diseased_count,
        "uncertain_count": uncertain_count,
        "pending_review_count": pending_review_count,
        "verified_count": verified_count,
        "overridden_count": overridden_count,
        "ai_agreement_pct": ai_agreement_pct,
        "misclassifications": misclassifications,
        "most_common_disease": most_common_disease,
        "by_disease": dict(disease_counts),
        "by_review_status": dict(review_counts),
        "by_day": by_day,
        "outbreak_alerts": outbreak_alerts,
    }


@app.get("/model-info")
def get_model_info(
    _user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with get_db() as conn:
        threshold = float(get_setting(conn, "confidence_threshold", str(config.CONFIDENCE_THRESHOLD)))
    return predictor.get_model_info(threshold_override=threshold)


@app.get("/model-info/confusion-matrix")
def get_confusion_matrix(
    _user: dict[str, Any] = Depends(get_current_user),
) -> FileResponse:
    if not config.CONFUSION_MATRIX_PATH.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Confusion matrix not generated yet")
    return FileResponse(str(config.CONFUSION_MATRIX_PATH), media_type="image/png")


@app.get("/notifications")
def list_notifications(user: dict[str, Any] = Depends(get_current_user)) -> list[dict[str, Any]]:
    with get_db() as conn:
        rows = conn.execute(
            "SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30",
            (user["id"],),
        ).fetchall()
    return [{**dict(r), "is_read": bool(r["is_read"])} for r in rows]


@app.post("/notifications/{notif_id}/read")
def mark_notification_read(
    notif_id: int,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, str]:
    with get_db() as conn:
        conn.execute(
            "UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?",
            (notif_id, user["id"]),
        )
    return {"status": "read"}


@app.post("/notifications/read-all")
def mark_all_notifications_read(user: dict[str, Any] = Depends(get_current_user)) -> dict[str, str]:
    with get_db() as conn:
        conn.execute("UPDATE notifications SET is_read = 1 WHERE user_id = ?", (user["id"],))
    return {"status": "all_read"}


@app.post("/support", status_code=status.HTTP_201_CREATED)
def submit_support_message(
    body: SupportMessageRequest,
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    now = utc_now_iso()
    with get_db() as conn:
        cursor = conn.execute(
            """
            INSERT INTO support_messages (user_id, user_name, kind, subject, message, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (user["id"], user["name"], body.kind, body.subject.strip(), body.message.strip(), now),
        )
        admins = conn.execute("SELECT id FROM users WHERE role = 'super_admin' AND is_active = 1").fetchall()
        for adm in admins:
            create_notification(
                conn,
                adm["id"],
                f"New {body.kind.title()} from {user['name']}",
                body.subject.strip(),
                "/admin",
            )
        row = conn.execute("SELECT * FROM support_messages WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return dict(row)


@app.get("/admin/support")
def list_support_messages(
    _admin: dict[str, Any] = Depends(require_roles("super_admin")),
) -> list[dict[str, Any]]:
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM support_messages ORDER BY id DESC LIMIT 100").fetchall()
    return [dict(r) for r in rows]


_TRANSLATION_CACHE: dict[tuple[str, str], str] = {}
_MAX_TRANSLATION_CACHE = 2000


async def _google_translate_one(
    client: httpx.AsyncClient,
    text: str,
    target_lang: str,
    source_lang: str = "auto",
) -> str:
    cleaned = text.strip()
    if not cleaned:
        return text
    if target_lang == source_lang:
        return text
    cache_key = (target_lang, cleaned)
    if cache_key in _TRANSLATION_CACHE:
        return _TRANSLATION_CACHE[cache_key]

    api_key = os.environ.get("GOOGLE_TRANSLATE_API_KEY", "").strip()
    translated = text
    try:
        if api_key:
            params: dict[str, Any] = {
                "q": cleaned,
                "target": target_lang,
                "format": "text",
                "key": api_key,
            }
            if source_lang != "auto":
                params["source"] = source_lang
            resp = await client.post(
                "https://translation.googleapis.com/language/translate/v2",
                params=params,
            )
            if resp.status_code == 200:
                data = resp.json()
                items = data.get("data", {}).get("translations", [])
                if items and items[0].get("translatedText"):
                    translated = items[0]["translatedText"]
        else:
            resp = await client.get(
                "https://translate.googleapis.com/translate_a/single",
                params={
                    "client": "gtx",
                    "sl": source_lang,
                    "tl": target_lang,
                    "dt": "t",
                    "q": cleaned,
                },
            )
            if resp.status_code == 200:
                payload = resp.json()
                if isinstance(payload, list) and payload and isinstance(payload[0], list):
                    joined = "".join(
                        chunk[0] for chunk in payload[0] if isinstance(chunk, list) and chunk and chunk[0]
                    )
                    if joined.strip():
                        translated = joined
    except Exception:
        translated = text

    if len(_TRANSLATION_CACHE) >= _MAX_TRANSLATION_CACHE:
        _TRANSLATION_CACHE.clear()
    _TRANSLATION_CACHE[cache_key] = translated
    return translated


@app.post("/translate")
async def translate_batch(body: TranslateBatchRequest) -> dict[str, Any]:
    """Translate dynamic UI/DB strings via Google Translate with in-memory caching."""
    unique_texts = list(dict.fromkeys(t for t in body.texts if isinstance(t, str)))
    if not unique_texts:
        return {"target_lang": body.target_lang, "translations": {}}

    async with httpx.AsyncClient(timeout=6.0) as client:
        results = await asyncio.gather(
            *(
                _google_translate_one(client, item, body.target_lang, body.source_lang)
                for item in unique_texts
            )
        )
    return {
        "target_lang": body.target_lang,
        "translations": dict(zip(unique_texts, results)),
    }


_TTS_CACHE: dict[tuple[str, str], bytes] = {}


def _chunk_tts_text(text: str, max_len: int = 180) -> list[str]:
    words = text.strip().split()
    chunks: list[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip() if current else word
        if len(candidate) <= max_len:
            current = candidate
        else:
            if current:
                chunks.append(current)
            current = word[:max_len]
    if current:
        chunks.append(current)
    return chunks


@app.post("/tts")
async def synthesize_speech(body: TtsRequest) -> Response:
    """Generate MP3 speech audio via Google Translate TTS for en/am/om."""
    cleaned = " ".join(body.text.strip().split())
    if not cleaned:
        raise HTTPException(status_code=400, detail="Text cannot be empty")

    cache_key = (body.lang, cleaned)
    if cache_key in _TTS_CACHE:
        return Response(content=_TTS_CACHE[cache_key], media_type="audio/mpeg")

    chunks = _chunk_tts_text(cleaned)
    # Google Translate TTS supports 'en' and 'am' natively, but not 'om';
    # East African Swahili ('sw') uses pure Latin vowels closer to Qubee phonetics than English.
    tts_lang = "sw" if body.lang == "om" else body.lang
    audio_parts: list[bytes] = []
    try:
        async with httpx.AsyncClient(
            timeout=8.0,
            headers={"User-Agent": "Mozilla/5.0"},
        ) as client:
            for chunk in chunks:
                resp = await client.get(
                    "https://translate.google.com/translate_tts",
                    params={
                        "ie": "UTF-8",
                        "client": "tw-ob",
                        "tl": tts_lang,
                        "q": chunk,
                    },
                )
                if resp.status_code != 200 or not resp.content:
                    raise HTTPException(
                        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                        detail=f"TTS unavailable for language '{body.lang}'",
                    )
                audio_parts.append(resp.content)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="TTS service unreachable",
        ) from exc

    combined = b"".join(audio_parts)
    if len(_TTS_CACHE) >= 200:
        _TTS_CACHE.clear()
    _TTS_CACHE[cache_key] = combined
    return Response(content=combined, media_type="audio/mpeg")
