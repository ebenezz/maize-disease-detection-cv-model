"""SQLite database initialization and query helpers for Maize Leaf Doctor."""

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from . import config


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).isoformat()


def _connect(db_path: Path | None = None) -> sqlite3.Connection:
    resolved_path = db_path or config.DB_PATH
    resolved_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(resolved_path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


@contextmanager
def get_db(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    """Yield a transactional SQLite connection."""
    conn = _connect(db_path)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _load_seed_advice() -> dict[str, Any]:
    if config.ADVICE_PATH.exists():
        return json.loads(config.ADVICE_PATH.read_text(encoding="utf-8"))
    return {
        "Healthy": {
            "display_name": "Healthy",
            "severity": "none",
            "summary": "Leaf appears healthy with uniform green coloration.",
            "symptoms": ["Uniform green leaf blade"],
            "treatment": ["No chemical treatment needed."],
        }
    }


def _seed_users(conn: sqlite3.Connection, hash_password_fn) -> None:
    existing = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    if existing > 0:
        return

    now = utc_now_iso()
    demo_users = [
        ("Abebe (Farmer)", "farmer@maize.local", "farmer123", "farmer"),
        ("Dr. Selam (Agronomist)", "agronomist@maize.local", "agro123", "agronomist"),
        ("System Admin", "admin@maize.local", "admin123", "super_admin"),
    ]
    for name, email, password, role in demo_users:
        conn.execute(
            """
            INSERT INTO users (name, email, password_hash, role, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (name, email, hash_password_fn(password), role, now),
        )


def _seed_advice(conn: sqlite3.Connection) -> None:
    existing = conn.execute("SELECT COUNT(*) FROM treatment_advice").fetchone()[0]
    if existing > 0:
        return

    now = utc_now_iso()
    seed = _load_seed_advice()
    for key, item in seed.items():
        conn.execute(
            """
            INSERT INTO treatment_advice (
                disease_key, display_name, severity, summary,
                symptoms_json, treatment_json, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                key,
                item.get("display_name", key),
                item.get("severity", "moderate"),
                item.get("summary", ""),
                json.dumps(item.get("symptoms", []), ensure_ascii=False),
                json.dumps(item.get("treatment", []), ensure_ascii=False),
                now,
            ),
        )


def init_db(hash_password_fn, db_path: Path | None = None) -> None:
    """Create SQLite schema if missing and seed initial users and treatment advice."""
    with get_db(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK (role IN ('farmer', 'agronomist', 'super_admin')),
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS scan_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                farmer_name TEXT NOT NULL,
                disease TEXT NOT NULL,
                confidence REAL NOT NULL,
                is_uncertain INTEGER NOT NULL DEFAULT 0,
                lat REAL NOT NULL,
                lng REAL NOT NULL,
                notes TEXT NOT NULL DEFAULT '',
                image_data_url TEXT,
                review_status TEXT NOT NULL DEFAULT 'auto_accepted'
                    CHECK (review_status IN ('auto_accepted', 'pending_review', 'verified', 'overridden')),
                verified_label TEXT,
                reviewed_by TEXT,
                reviewed_at TEXT,
                review_notes TEXT NOT NULL DEFAULT '',
                client_id TEXT UNIQUE,
                timestamp TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS treatment_advice (
                disease_key TEXT PRIMARY KEY,
                display_name TEXT NOT NULL,
                severity TEXT NOT NULL,
                summary TEXT NOT NULL,
                symptoms_json TEXT NOT NULL,
                treatment_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_scan_logs_disease ON scan_logs(disease);
            CREATE INDEX IF NOT EXISTS idx_scan_logs_review ON scan_logs(review_status);
            CREATE INDEX IF NOT EXISTS idx_scan_logs_user ON scan_logs(user_id);
            """
        )
        _seed_users(conn, hash_password_fn)
        _seed_advice(conn)


def serialize_advice_row(row: sqlite3.Row) -> dict[str, Any]:
    """Convert a treatment_advice row into an API-ready dictionary."""
    return {
        "disease_key": row["disease_key"],
        "display_name": row["display_name"],
        "severity": row["severity"],
        "summary": row["summary"],
        "symptoms": json.loads(row["symptoms_json"]),
        "treatment": json.loads(row["treatment_json"]),
        "updated_at": row["updated_at"],
    }


def export_advice_to_json(conn: sqlite3.Connection, out_path: Path | None = None) -> None:
    """Persist current advice rows back to data/treatment_advice.json."""
    resolved_out = out_path or config.ADVICE_PATH
    rows = conn.execute("SELECT * FROM treatment_advice ORDER BY disease_key").fetchall()
    payload = {}
    for row in rows:
        item = serialize_advice_row(row)
        payload[item["disease_key"]] = {
            "display_name": item["display_name"],
            "severity": item["severity"],
            "summary": item["summary"],
            "symptoms": item["symptoms"],
            "treatment": item["treatment"],
        }
    resolved_out.parent.mkdir(parents=True, exist_ok=True)
    resolved_out.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def serialize_log_row(row: sqlite3.Row) -> dict[str, Any]:
    """Convert a scan_logs row into an API-ready dictionary."""
    return {
        "id": row["id"],
        "user_id": row["user_id"],
        "farmer_name": row["farmer_name"],
        "disease": row["disease"],
        "confidence": float(row["confidence"]),
        "confidence_pct": round(float(row["confidence"]) * 100, 1),
        "is_uncertain": bool(row["is_uncertain"]),
        "lat": float(row["lat"]),
        "lng": float(row["lng"]),
        "notes": row["notes"] or "",
        "image_data_url": row["image_data_url"],
        "review_status": row["review_status"],
        "verified_label": row["verified_label"],
        "reviewed_by": row["reviewed_by"],
        "reviewed_at": row["reviewed_at"],
        "review_notes": row["review_notes"] or "",
        "client_id": row["client_id"],
        "timestamp": row["timestamp"],
    }
