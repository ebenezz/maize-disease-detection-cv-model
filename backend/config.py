"""Configuration constants and paths for the Maize Leaf Doctor backend."""

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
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

DEFAULT_CLASSES = [
    "Healthy",
    "Common Rust",
    "Gray Leaf Spot",
    "Northern Leaf Blight",
]

VALID_ROLES = ("farmer", "agronomist", "super_admin")
VALID_SEVERITIES = ("none", "low", "moderate", "high")
VALID_REVIEW_STATUSES = ("auto_accepted", "pending_review", "verified", "overridden", "retake_requested")
