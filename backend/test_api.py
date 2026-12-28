"""Integration tests for Maize Leaf Doctor FastAPI backend."""

import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from backend import config
from backend.auth import hash_password
from backend.db import init_db
from backend.main import app


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_file = tmp_path / "test_maize.db"
    advice_file = tmp_path / "treatment_advice.json"
    advice_file.write_text(
        (Path(__file__).resolve().parent.parent / "data" / "treatment_advice.json").read_text(encoding="utf-8"),
        encoding="utf-8",
    )
    monkeypatch.setattr(config, "DATABASE_URL", "")
    monkeypatch.setattr(config, "DB_PATH", db_file)
    monkeypatch.setattr(config, "ADVICE_PATH", advice_file)
    monkeypatch.setattr(config, "MODEL_PATH", tmp_path / "missing.tflite")
    init_db(hash_password, db_file)
    with TestClient(app) as test_client:
        yield test_client


def _login(client: TestClient, email: str, password: str) -> dict[str, str]:
    res = client.post("/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _make_png(rgb: tuple[int, int, int]) -> bytes:
    img = Image.new("RGB", (64, 64), color=rgb)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_rbac_enforcement(client: TestClient) -> None:
    farmer_headers = _login(client, "farmer@maize.local", "farmer123")
    agro_headers = _login(client, "agronomist@maize.local", "agro123")
    admin_headers = _login(client, "admin@maize.local", "admin123")

    assert client.get("/analytics").status_code == 401
    assert client.get("/analytics", headers=farmer_headers).status_code == 403
    assert client.get("/review-queue", headers=farmer_headers).status_code == 403
    assert client.get("/admin/users", headers=agro_headers).status_code == 403

    assert client.get("/review-queue", headers=agro_headers).status_code == 200
    assert client.get("/analytics", headers=admin_headers).status_code == 200
    assert len(client.get("/admin/users", headers=admin_headers).json()) == 3


def test_predict_log_sync_and_agronomist_review_flow(client: TestClient) -> None:
    farmer_headers = _login(client, "farmer@maize.local", "farmer123")
    agro_headers = _login(client, "agronomist@maize.local", "agro123")
    admin_headers = _login(client, "admin@maize.local", "admin123")

    # Green leaf heuristic -> Healthy
    res = client.post(
        "/predict",
        headers=farmer_headers,
        files={"file": ("leaf.png", _make_png((30, 160, 40)), "image/png")},
    )
    assert res.status_code == 200
    data = res.json()
    assert data["label"] == "Healthy"
    assert data["is_uncertain"] is False
    assert data["advice"]["display_name"] == "Healthy"

    # Low-confidence demo override -> Uncertain (< 0.65)
    low_res = client.post(
        "/predict",
        headers=farmer_headers,
        files={"file": ("dark.png", _make_png((20, 20, 20)), "image/png")},
        data={"demo_override": "low_conf"},
    )
    assert low_res.status_code == 200
    low_data = low_res.json()
    assert low_data["is_uncertain"] is True
    assert low_data["confidence"] < 0.65

    # Non-leaf image (blue wall/object) -> rejected by pre-inference leaf guardrail
    non_leaf = client.post(
        "/predict",
        headers=farmer_headers,
        files={"file": ("wall.png", _make_png((60, 100, 210)), "image/png")},
    )
    assert non_leaf.status_code == 200
    non_leaf_data = non_leaf.json()
    assert non_leaf_data["is_valid_leaf"] is False
    assert non_leaf_data["advice"] is None
    assert non_leaf_data["rejection_reason"]

    # Offline batch sync with idempotent client_id
    sync_payload = {
        "items": [
            {
                "disease": low_data["label"],
                "confidence": low_data["confidence"],
                "is_uncertain": True,
                "lat": 9.03,
                "lng": 38.74,
                "notes": "Captured in shade",
                "client_id": "offline-uuid-1",
            },
            {
                "disease": "Healthy",
                "confidence": 0.91,
                "is_uncertain": False,
                "lat": 9.04,
                "lng": 38.75,
                "client_id": "offline-uuid-2",
            },
        ]
    }
    first_sync = client.post("/logs/sync", headers=farmer_headers, json=sync_payload)
    assert first_sync.status_code == 200
    assert first_sync.json()["synced_count"] == 2

    # Repeat sync with same client_ids must not duplicate rows
    client.post("/logs/sync", headers=farmer_headers, json=sync_payload)
    all_logs = client.get("/logs", headers=admin_headers).json()
    assert len(all_logs) == 2

    # Pending review queue contains the uncertain scan
    queue = client.get("/review-queue?status=pending_review", headers=agro_headers).json()
    assert len(queue) == 1
    pending_id = queue[0]["id"]

    # Agronomist overrides label to Gray Leaf Spot
    reviewed = client.put(
        f"/review-queue/{pending_id}",
        headers=agro_headers,
        json={
            "action": "overridden",
            "verified_label": "Gray Leaf Spot",
            "review_notes": "Rectangular vein-bounded lesions visible.",
            "review_urgency": "urgent",
        },
    )
    assert reviewed.status_code == 200
    assert reviewed.json()["review_status"] == "overridden"
    assert reviewed.json()["verified_label"] == "Gray Leaf Spot"
    assert reviewed.json()["review_urgency"] == "urgent"

    # Analytics reflects overridden label & misclassification insights
    analytics = client.get("/analytics", headers=agro_headers).json()
    assert analytics["total_scans"] == 2
    assert analytics["pending_review_count"] == 0
    assert analytics["overridden_count"] == 1
    assert analytics["by_disease"]["Gray Leaf Spot"] == 1
    assert len(analytics["misclassifications"]) == 1

    # Export CSV & JSON
    csv_res = client.get("/logs/export?format=csv", headers=admin_headers)
    assert csv_res.status_code == 200
    assert "Gray Leaf Spot" in csv_res.text

    json_res = client.get("/logs/export?format=json", headers=admin_headers)
    assert json_res.status_code == 200
    assert len(json_res.json()) == 2


def test_advice_update_persists(client: TestClient) -> None:
    admin_headers = _login(client, "admin@maize.local", "admin123")
    res = client.put(
        "/advice/Common%20Rust",
        headers=admin_headers,
        json={
            "display_name": "Common Rust",
            "severity": "moderate",
            "summary": "Updated rust summary.",
            "symptoms": ["Cinnamon pustules"],
            "treatment": ["Scout weekly", "Use resistant hybrid"],
        },
    )
    assert res.status_code == 200
    assert res.json()["summary"] == "Updated rust summary."
    advice_map = client.get("/advice").json()
    assert advice_map["Common Rust"]["summary"] == "Updated rust summary."


def test_admin_user_management_and_log_filters(client: TestClient) -> None:
    admin_headers = _login(client, "admin@maize.local", "admin123")

    created = client.post(
        "/admin/users",
        headers=admin_headers,
        json={
            "name": "Field Scout 2",
            "email": "scout2@maize.local",
            "password": "password123",
            "role": "farmer",
        },
    )
    assert created.status_code == 201
    uid = created.json()["id"]
    assert created.json()["is_active"] is True

    # Promote to agronomist and deactivate
    updated = client.patch(
        f"/admin/users/{uid}",
        headers=admin_headers,
        json={"role": "agronomist", "is_active": False},
    )
    assert updated.status_code == 200
    assert updated.json()["role"] == "agronomist"
    assert updated.json()["is_active"] is False

    # Deactivated user cannot log in
    blocked = client.post("/auth/login", json={"email": "scout2@maize.local", "password": "password123"})
    assert blocked.status_code == 403

    # Delete user
    deleted = client.delete(f"/admin/users/{uid}", headers=admin_headers)
    assert deleted.status_code == 200


def test_profile_and_password_reset_flow(client: TestClient) -> None:
    farmer_headers = _login(client, "farmer@maize.local", "farmer123")

    # Update profile name
    prof = client.patch("/auth/profile", headers=farmer_headers, json={"name": "Abebe Bekele"})
    assert prof.status_code == 200
    assert prof.json()["user"]["name"] == "Abebe Bekele"

    # Change password
    chg = client.post(
        "/auth/change-password",
        headers=farmer_headers,
        json={"current_password": "farmer123", "new_password": "newpass123"},
    )
    assert chg.status_code == 200
    _login(client, "farmer@maize.local", "newpass123")

    # Forgot + reset password
    forgot = client.post("/auth/forgot-password", json={"email": "farmer@maize.local"})
    assert forgot.status_code == 200
    code = forgot.json()["demo_reset_code"]
    assert code

    reset = client.post(
        "/auth/reset-password",
        json={"email": "farmer@maize.local", "reset_code": code, "new_password": "farmer123"},
    )
    assert reset.status_code == 200
    _login(client, "farmer@maize.local", "farmer123")


def test_super_admin_audit_model_settings_and_retraining_export(client: TestClient) -> None:
    admin_headers = _login(client, "admin@maize.local", "admin123")

    # Update confidence threshold
    settings = client.put(
        "/admin/model-settings",
        headers=admin_headers,
        json={"confidence_threshold": 0.72},
    )
    assert settings.status_code == 200
    assert settings.json()["confidence_threshold"] == 0.72

    # Admin reset farmer password
    users = client.get("/admin/users", headers=admin_headers).json()
    farmer_id = next(u["id"] for u in users if u["email"] == "farmer@maize.local")
    rp = client.post(
        f"/admin/users/{farmer_id}/reset-password",
        headers=admin_headers,
        json={"new_password": "temppass123"},
    )
    assert rp.status_code == 200
    _login(client, "farmer@maize.local", "temppass123")

    # Retraining ZIP export
    zip_res = client.get("/admin/retraining-export", headers=admin_headers)
    assert zip_res.status_code == 200
    assert zip_res.headers["content-type"] == "application/zip"

    # Audit log contains recorded actions
    audit = client.get("/admin/audit", headers=admin_headers).json()
    actions = {entry["action"] for entry in audit}
    assert {"update_model_settings", "reset_user_password", "export_retraining_bundle"}.issubset(actions)


def test_agronomist_retake_and_advisory_broadcast(client: TestClient) -> None:
    farmer_headers = _login(client, "farmer@maize.local", "farmer123")
    agro_headers = _login(client, "agronomist@maize.local", "agro123")

    created = client.post(
        "/logs",
        headers=farmer_headers,
        json={
            "disease": "Common Rust",
            "confidence": 0.42,
            "is_uncertain": True,
            "lat": 9.03,
            "lng": 38.74,
            "notes": "Blurry leaf photo",
        },
    )
    assert created.status_code == 201
    log_id = created.json()["id"]

    retake = client.put(
        f"/review-queue/{log_id}",
        headers=agro_headers,
        json={"action": "retake_requested", "review_notes": "Please retake in daylight."},
    )
    assert retake.status_code == 200
    assert retake.json()["review_status"] == "retake_requested"

    advisory = client.post(
        "/agronomist/advisory",
        headers=agro_headers,
        json={"title": "Scout for Rust", "message": "Check lower leaves after rain."},
    )
    assert advisory.status_code == 201
    assert advisory.json()["sent_count"] >= 1

    notifs = client.get("/notifications", headers=farmer_headers).json()
    titles = [n["title"] for n in notifs]
    assert any("Photo Retake Requested" in t for t in titles)
    assert any("Field Advisory: Scout for Rust" in t for t in titles)


def test_translate_batch_endpoint(client):
    res = client.post(
        "/translate",
        json={"texts": ["Healthy leaf", "Apply fungicide"], "target_lang": "am", "source_lang": "en"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["target_lang"] == "am"
    assert set(body["translations"].keys()) == {"Healthy leaf", "Apply fungicide"}

    bad = client.post("/translate", json={"texts": ["Hello"], "target_lang": "fr"})
    assert bad.status_code == 422


def test_guest_predict_endpoint(client: TestClient) -> None:
    res = client.post(
        "/predict/guest",
        files={"file": ("leaf.png", _make_png((30, 160, 40)), "image/png")},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["label"] == "Healthy"
    assert body["is_valid_leaf"] is True

    wall = client.post(
        "/predict/guest",
        files={"file": ("wall.png", _make_png((60, 100, 210)), "image/png")},
    )
    assert wall.status_code == 200
    assert wall.json()["is_valid_leaf"] is False
