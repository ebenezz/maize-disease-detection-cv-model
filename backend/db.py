"""Database initialization and query helpers (SQLite + Supabase Postgres)."""

import json
import re
import sqlite3
import threading
from collections.abc import Generator
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from . import config

_RETURNING_TABLES = {
    "users",
    "scan_logs",
    "password_resets",
    "audit_logs",
    "notifications",
    "support_messages",
}
_INSERT_TABLE_RE = re.compile(r"^\s*INSERT\s+INTO\s+([a-z_]\w*)\b", re.IGNORECASE)


class _HybridRow(dict):
    """Row mapping supporting both ``row['col']`` and positional ``row[0]`` access."""

    def __init__(self, columns: list[str], values: tuple[Any, ...]):
        super().__init__(zip(columns, values))
        self._values = values

    def __getitem__(self, key: str | int) -> Any:
        if isinstance(key, int):
            return self._values[key]
        return super().__getitem__(key)


class _PgCursorWrapper:
    """Wraps a psycopg cursor to expose sqlite3-compatible ``fetchone``, ``fetchall``, and ``lastrowid``."""

    def __init__(self, cursor: Any, lastrowid: int | None = None):
        self._cursor = cursor
        self.lastrowid = lastrowid
        self._columns: list[str] = (
            [desc[0] for desc in cursor.description] if cursor.description else []
        )

    def fetchone(self) -> _HybridRow | None:
        row = self._cursor.fetchone()
        if row is None:
            return None
        return _HybridRow(self._columns, tuple(row))

    def fetchall(self) -> list[_HybridRow]:
        rows = self._cursor.fetchall()
        return [_HybridRow(self._columns, tuple(r)) for r in rows]


class _PgConnectionWrapper:
    """Wraps a psycopg connection to translate ``?`` placeholders and ``INSERT ... RETURNING id``."""

    def __init__(self, pg_conn: Any):
        self._conn = pg_conn

    def execute(self, sql: str, params: tuple[Any, ...] | list[Any] = ()) -> _PgCursorWrapper:
        translated = sql.replace("?", "%s")
        lastrowid: int | None = None
        insert_match = _INSERT_TABLE_RE.match(translated)
        needs_returning = (
            insert_match is not None
            and insert_match.group(1).lower() in _RETURNING_TABLES
            and "returning" not in translated.lower()
        )
        if needs_returning:
            translated = f"{translated.rstrip().rstrip(';')} RETURNING id"

        cur = self._conn.execute(translated, tuple(params) if params else ())
        if needs_returning:
            row = cur.fetchone()
            if row:
                lastrowid = int(row[0])
        return _PgCursorWrapper(cur, lastrowid=lastrowid)

    def executescript(self, script: str) -> None:
        for stmt in script.split(";"):
            cleaned = stmt.strip()
            if cleaned:
                self._conn.execute(cleaned)

    def commit(self) -> None:
        self._conn.commit()

    def rollback(self) -> None:
        self._conn.rollback()

    def close(self) -> None:
        self._conn.close()


def _is_postgres(db_path: Path | None = None) -> bool:
    return db_path is None and config.DATABASE_URL.startswith(("postgres://", "postgresql://"))


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).isoformat()


def _connect(db_path: Path | None = None) -> Any:
    if _is_postgres(db_path):
        import psycopg  # type: ignore[import-not-found]

        pg_conn = psycopg.connect(config.DATABASE_URL, autocommit=False)
        return _PgConnectionWrapper(pg_conn)

    resolved_path = db_path or config.DB_PATH
    resolved_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(resolved_path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def _target_key(db_path: Path | None = None) -> str:
    if _is_postgres(db_path):
        return f"pg:{config.DATABASE_URL}"
    return f"sqlite:{(db_path or config.DB_PATH).resolve()}"


_INITIALIZED_TARGETS: set[str] = set()
_INIT_LOCK = threading.Lock()


@contextmanager
def get_db(db_path: Path | None = None, _initializing: bool = False) -> Generator[Any, None, None]:
    """Yield a transactional database connection (Supabase Postgres or local SQLite)."""
    if not _initializing:
        key = _target_key(db_path)
        if key not in _INITIALIZED_TARGETS:
            from .auth import hash_password

            init_db(hash_password, db_path)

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


def _seed_users(conn: Any, hash_password_fn) -> None:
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


def _seed_advice(conn: Any) -> None:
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


def _init_postgres_schema(conn: _PgConnectionWrapper) -> None:
    schema_path = Path(__file__).resolve().parent / "supabase_schema.sql"
    conn.executescript(schema_path.read_text(encoding="utf-8"))


def _init_sqlite_schema(conn: Any) -> None:
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK (role IN ('farmer', 'agronomist', 'super_admin')),
            is_active INTEGER NOT NULL DEFAULT 1,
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
            plot_name TEXT NOT NULL DEFAULT '',
            notes TEXT NOT NULL DEFAULT '',
            image_data_url TEXT,
            review_status TEXT NOT NULL DEFAULT 'auto_accepted'
                CHECK (review_status IN ('auto_accepted', 'pending_review', 'verified', 'overridden', 'retake_requested')),
            verified_label TEXT,
            reviewed_by TEXT,
            reviewed_at TEXT,
            review_notes TEXT NOT NULL DEFAULT '',
            review_urgency TEXT NOT NULL DEFAULT 'monitor',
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

        CREATE TABLE IF NOT EXISTS password_resets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT NOT NULL,
            reset_code TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            used INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS audit_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            actor_id INTEGER,
            actor_name TEXT NOT NULL,
            action TEXT NOT NULL,
            target TEXT NOT NULL DEFAULT '',
            details TEXT NOT NULL DEFAULT '',
            timestamp TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS notifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            title TEXT NOT NULL,
            message TEXT NOT NULL,
            link TEXT NOT NULL DEFAULT '',
            is_read INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS support_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            user_name TEXT NOT NULL,
            kind TEXT NOT NULL CHECK (kind IN ('issue', 'feedback')),
            subject TEXT NOT NULL,
            message TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_scan_logs_disease ON scan_logs(disease);
        CREATE INDEX IF NOT EXISTS idx_scan_logs_review ON scan_logs(review_status);
        CREATE INDEX IF NOT EXISTS idx_scan_logs_user ON scan_logs(user_id);
        """
    )
    user_cols = {row["name"] for row in conn.execute("PRAGMA table_info(users)").fetchall()}
    if "is_active" not in user_cols:
        conn.execute("ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1")
    log_cols = {row["name"] for row in conn.execute("PRAGMA table_info(scan_logs)").fetchall()}
    if "plot_name" not in log_cols:
        conn.execute("ALTER TABLE scan_logs ADD COLUMN plot_name TEXT NOT NULL DEFAULT ''")
    if "review_urgency" not in log_cols:
        conn.execute("ALTER TABLE scan_logs ADD COLUMN review_urgency TEXT NOT NULL DEFAULT 'monitor'")
    table_sql_row = conn.execute(
        "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'scan_logs'"
    ).fetchone()
    if table_sql_row and "retake_requested" not in (table_sql_row["sql"] or ""):
        conn.executescript(
            """
            PRAGMA foreign_keys = OFF;
            ALTER TABLE scan_logs RENAME TO scan_logs_old;
            CREATE TABLE scan_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                farmer_name TEXT NOT NULL,
                disease TEXT NOT NULL,
                confidence REAL NOT NULL,
                is_uncertain INTEGER NOT NULL DEFAULT 0,
                lat REAL NOT NULL,
                lng REAL NOT NULL,
                plot_name TEXT NOT NULL DEFAULT '',
                notes TEXT NOT NULL DEFAULT '',
                image_data_url TEXT,
                review_status TEXT NOT NULL DEFAULT 'auto_accepted'
                    CHECK (review_status IN ('auto_accepted', 'pending_review', 'verified', 'overridden', 'retake_requested')),
                verified_label TEXT,
                reviewed_by TEXT,
                reviewed_at TEXT,
                review_notes TEXT NOT NULL DEFAULT '',
                review_urgency TEXT NOT NULL DEFAULT 'monitor',
                client_id TEXT UNIQUE,
                timestamp TEXT NOT NULL
            );
            INSERT INTO scan_logs (
                id, user_id, farmer_name, disease, confidence, is_uncertain,
                lat, lng, plot_name, notes, image_data_url, review_status,
                verified_label, reviewed_by, reviewed_at, review_notes,
                review_urgency, client_id, timestamp
            )
            SELECT
                id, user_id, farmer_name, disease, confidence, is_uncertain,
                lat, lng, plot_name, notes, image_data_url, review_status,
                verified_label, reviewed_by, reviewed_at, review_notes,
                review_urgency, client_id, timestamp
            FROM scan_logs_old;
            DROP TABLE scan_logs_old;
            CREATE INDEX IF NOT EXISTS idx_scan_logs_disease ON scan_logs(disease);
            CREATE INDEX IF NOT EXISTS idx_scan_logs_review ON scan_logs(review_status);
            CREATE INDEX IF NOT EXISTS idx_scan_logs_user ON scan_logs(user_id);
            PRAGMA foreign_keys = ON;
            """
        )


def init_db(hash_password_fn, db_path: Path | None = None) -> None:
    """Create schema if missing (Postgres or SQLite) and seed initial users and treatment advice."""
    key = _target_key(db_path)
    with _INIT_LOCK:
        with get_db(db_path, _initializing=True) as conn:
            if _is_postgres(db_path):
                _init_postgres_schema(conn)
            else:
                _init_sqlite_schema(conn)
            _seed_users(conn, hash_password_fn)
            _seed_advice(conn)
            _INITIALIZED_TARGETS.add(key)


def serialize_advice_row(row: Any) -> dict[str, Any]:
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


def export_advice_to_json(conn: Any, out_path: Path | None = None) -> None:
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


def record_audit(
    conn: Any,
    actor: dict[str, Any],
    action: str,
    target: str = "",
    details: str = "",
) -> None:
    """Insert an administrative audit trail entry."""
    conn.execute(
        """
        INSERT INTO audit_logs (actor_id, actor_name, action, target, details, timestamp)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (actor.get("id"), actor.get("name", "System"), action, target, details, utc_now_iso()),
    )


def get_setting(conn: Any, key: str, default: str) -> str:
    """Fetch a persisted setting value or return default."""
    row = conn.execute("SELECT value FROM app_settings WHERE key = ?", (key,)).fetchone()
    return str(row["value"]) if row else default


def create_notification(
    conn: Any,
    user_id: int,
    title: str,
    message: str,
    link: str = "",
) -> None:
    """Create an in-app notification for a specific user."""
    conn.execute(
        """
        INSERT INTO notifications (user_id, title, message, link, is_read, created_at)
        VALUES (?, ?, ?, ?, 0, ?)
        """,
        (user_id, title, message, link, utc_now_iso()),
    )


def set_setting(conn: Any, key: str, value: str) -> None:
    """Persist a setting value."""
    conn.execute(
        """
        INSERT INTO app_settings (key, value) VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
        """,
        (key, value),
    )


def serialize_log_row(row: Any) -> dict[str, Any]:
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
        "plot_name": row["plot_name"] if "plot_name" in row.keys() and row["plot_name"] else "",
        "notes": row["notes"] or "",
        "image_data_url": row["image_data_url"],
        "review_status": row["review_status"],
        "verified_label": row["verified_label"],
        "reviewed_by": row["reviewed_by"],
        "reviewed_at": row["reviewed_at"],
        "review_notes": row["review_notes"] or "",
        "review_urgency": row["review_urgency"] if "review_urgency" in row.keys() and row["review_urgency"] else "monitor",
        "client_id": row["client_id"],
        "timestamp": row["timestamp"],
    }
