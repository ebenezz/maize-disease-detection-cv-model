# Maize Leaf Doctor — Crop Disease Detection (Web + TFLite)

A low-cost, mobile-friendly web application and computer vision pipeline to help farmers detect maize leaf diseases early using a phone or webcam, get actionable treatment advice, log detections on a map, and route uncertain scans to an agronomist/admin dashboard.

## Problem & Solution
Farmers often notice crop diseases too late and may lack timely access to an agronomist.
- **Capture**: Point a phone or laptop camera at a maize leaf.
- **Diagnose**: A MobileNetV2 TFLite model classifies the leaf into 4 classes (**Healthy**, **Common Rust**, **Gray Leaf Spot**, **Northern Leaf Blight**) with a confidence score and a `< 65%` low-confidence guardrail.
- **Advise, Log & Monitor**: Displays treatment steps, logs GPS coordinates + timestamp on an interactive Leaflet map, and provides role-based dashboards for **Farmer**, **Agronomist**, and **Super Admin**.

## Repository Structure
```text
maize-disease-detection-cv-model/
├── README.md
├── IMPLEMENTATION_PLAN.md
├── .gitignore
├── data/
│   ├── raw/                   # PlantVillage + field photos (gitignored)
│   └── treatment_advice.json  # Disease -> symptoms + treatment steps
├── ml/
│   ├── checkpoints/           # Trained .tflite, .keras, labels.txt & confusion_matrix.png
│   ├── requirements.txt       # TensorFlow & ML training dependencies
│   ├── train.py               # MobileNetV2 transfer learning + augmentation
│   └── export_tflite.py       # Export to .tflite + verify inference
├── backend/
│   ├── requirements.txt       # FastAPI + SQLite + pytest dependencies
│   ├── main.py                # REST API (auth/RBAC, /predict, /logs, /review-queue, /advice)
│   ├── db.py                  # SQLite schema & demo seed data
│   ├── auth.py                # Password hashing & HS256 JWT RBAC
│   ├── inference.py           # TFLite inference + demo fallback
│   └── test_api.py            # Backend API test suite
├── web/                       # Next.js 15 App Router frontend (Farmer, Agronomist, Super Admin)
└── app/                       # Legacy Phase 1 static HTML/JS reference
```

---

## Prerequisites
- **Python 3.12** *(TensorFlow 2.18 requires Python 3.9–3.12; Python 3.13/3.14 is not supported)*
- **Node.js 18+** and `npm`
- *(Optional)* [`uv`](https://docs.astral.sh/uv/) for fast Python virtual environment setup

> **Note:** The trained model (`ml/checkpoints/maize_mobilenetv2.tflite`) is already included in this repository, so you can run real TFLite inference immediately without downloading the dataset or retraining.

---

## Quick Start (Run the Full-Stack App)

### 1. Start the Backend (Terminal 1, from repo root)

**macOS / Linux:**
```bash
python3.12 -m venv ml/.venv
source ml/.venv/bin/activate
pip install -r backend/requirements.txt -r ml/requirements.txt
uvicorn backend.main:app --reload --port 8000
```
*(Or with `uv`: `uv venv --python 3.12 ml/.venv && uv pip install --python ml/.venv/bin/python -r backend/requirements.txt -r ml/requirements.txt`, then `ml/.venv/bin/uvicorn backend.main:app --reload --port 8000`.)*

**Windows (PowerShell):**
```powershell
py -3.12 -m venv ml\.venv
.\ml\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt -r ml\requirements.txt
uvicorn backend.main:app --reload --port 8000
```

- API & interactive Swagger docs: `http://localhost:8000/docs`
- Verify `GET /model-info` returns `"model_mode": "tflite"`.
- Run API tests:
  ```bash
  pytest backend/test_api.py
  ```

### 2. Start the Frontend (Terminal 2)
```bash
cd web
npm install
npm run dev
```
Open `http://localhost:3000` in your browser.

### 3. Demo Accounts (Seeded Automatically)
| Role | Email | Password |
| :--- | :--- | :--- |
| **Farmer** | `farmer@maize.local` | `farmer123` |
| **Agronomist** | `agronomist@maize.local` | `agro123` |
| **Super Admin** | `admin@maize.local` | `admin123` |

*(Legacy static reference in `app/` can still be served from the repo root with `python3 -m http.server 8080` → `http://localhost:8080/app/`.)*

---

## Optional: Retrain or Fine-Tune the Model
1. Place your 4 class folders inside `data/raw/`:
   - `data/raw/Healthy/`
   - `data/raw/Common_Rust/`
   - `data/raw/Gray_Leaf_Spot/`
   - `data/raw/Northern_Leaf_Blight/` *(or `Blight/`)*
2. Run training and TFLite export from the repo root (with `ml/.venv` activated):
   ```bash
   python ml/train.py --data_dir data/raw --output_dir ml/checkpoints --epochs 15
   python ml/export_tflite.py --model_path ml/checkpoints/maize_mobilenetv2.keras --output_dir ml/checkpoints
   ```
   Restart `uvicorn` (or it will hot-reload the updated `.tflite` on the next `/predict` or `/model-info` request).

---

## Optional Environment Variables
| Variable | Default | Description |
| :--- | :--- | :--- |
| `MAIZE_CONFIDENCE_THRESHOLD` | `0.65` | Predictions below this score are flagged as uncertain |
| `MAIZE_JWT_SECRET` | dev secret | Signing key for JWT auth tokens (set in production) |
| `MAIZE_DATA_DIR` | `./data` | Directory for `maize_logs.db` and `treatment_advice.json` |
| `MAIZE_CHECKPOINTS_DIR` | `./ml/checkpoints` | Directory for `.tflite` model and `labels.txt` |
