"""Configuration constants and paths for the Maize Leaf Doctor backend."""

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _load_dotenv(env_path: Path) -> None:
    """Populate os.environ from a local .env file without overriding existing env vars."""
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key:
            os.environ.setdefault(key, value)


_load_dotenv(BASE_DIR / ".env")

DATA_DIR = Path(os.environ.get("MAIZE_DATA_DIR", BASE_DIR / "data"))
DB_PATH = Path(os.environ.get("MAIZE_DB_PATH", DATA_DIR / "maize_logs.db"))
ADVICE_PATH = Path(os.environ.get("MAIZE_ADVICE_PATH", DATA_DIR / "treatment_advice.json"))

CHECKPOINTS_DIR = Path(os.environ.get("MAIZE_CHECKPOINTS_DIR", BASE_DIR / "ml" / "checkpoints"))
MODEL_PATH = CHECKPOINTS_DIR / "maize_mobilenetv2.tflite"
LABELS_PATH = CHECKPOINTS_DIR / "labels.txt"
CONFUSION_MATRIX_PATH = CHECKPOINTS_DIR / "confusion_matrix.png"

CONFIDENCE_THRESHOLD = float(os.environ.get("MAIZE_CONFIDENCE_THRESHOLD", "0.65"))
JWT_SECRET = os.environ.get("MAIZE_JWT_SECRET", "dev-maize-leaf-doctor-secret-change-in-prod")
TOKEN_EXPIRE_HOURS = int(os.environ.get("MAIZE_TOKEN_EXPIRE_HOURS", "24"))

# Supabase Postgres & Storage (optional; falls back to local SQLite + base64 if unset)
DATABASE_URL = (os.environ.get("DATABASE_URL") or os.environ.get("SUPABASE_DB_URL") or "").strip()
SUPABASE_URL = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_SERVICE_ROLE_KEY = (
    os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or os.environ.get("SUPABASE_KEY") or ""
).strip()
SUPABASE_STORAGE_BUCKET = os.environ.get("SUPABASE_STORAGE_BUCKET", "maize-leaf-images").strip()

# Gmail App Password / SMTP Email Notifications (optional)
SMTP_HOST = os.environ.get("SMTP_HOST", "smtp.gmail.com").strip()
SMTP_PORT = int(os.environ.get("SMTP_PORT", "587"))
SMTP_USER = os.environ.get("SMTP_USER", "").strip()
SMTP_APP_PASSWORD = (os.environ.get("SMTP_APP_PASSWORD") or os.environ.get("SMTP_PASSWORD") or "").strip()
SMTP_FROM_EMAIL = (os.environ.get("SMTP_FROM_EMAIL") or SMTP_USER).strip()
SMTP_FROM_NAME = os.environ.get("SMTP_FROM_NAME", "Maize Leaf Doctor").strip()

DEFAULT_CLASSES = [
    "Healthy",
    "Common Rust",
    "Gray Leaf Spot",
    "Northern Leaf Blight",
]

VALID_ROLES = ("farmer", "agronomist", "super_admin")
VALID_SEVERITIES = ("none", "low", "moderate", "high")
VALID_REVIEW_STATUSES = ("auto_accepted", "pending_review", "verified", "overridden", "retake_requested")
