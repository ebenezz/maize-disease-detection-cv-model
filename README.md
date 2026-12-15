# Maize Leaf Doctor — Crop Disease Detection (Web + TFLite)

A low-cost, mobile-friendly web application and computer vision pipeline to help farmers detect maize leaf diseases early using a phone or webcam, get actionable treatment advice, and log detections on a map.

## Problem & Solution
Farmers often notice crop diseases too late and may lack timely access to an agronomist.
- **Capture**: Point a phone or laptop camera at a maize leaf.
- **Diagnose**: A MobileNetV2 model classifies the leaf into one of 4 classes (**Healthy**, **Common Rust**, **Gray Leaf Spot**, **Northern Leaf Blight**) with a confidence score.
- **Advise & Log**: Displays short, practical treatment steps and logs the result with GPS coordinates and timestamp on an interactive Leaflet map.

## Repository Structure
```text
maize-disease-detection-cv-model/
├── README.md
├── .gitignore
├── data/
│   ├── raw/                   # PlantVillage + field photos (gitignored)
│   └── treatment_advice.json  # Disease -> symptoms + treatment steps
├── ml/
│   ├── requirements.txt       # Python ML dependencies
│   ├── train.py               # MobileNetV2 transfer learning + augmentation
│   └── export_tflite.py       # Export to .tflite + labels.txt
├── backend/
│   ├── requirements.txt       # FastAPI + SQLite + inference dependencies
│   ├── main.py                # REST API (auth/RBAC, /predict, /logs, /review-queue, /advice)
│   ├── db.py                  # SQLite schema & seed data
│   ├── auth.py                # Password hashing & HS256 JWT RBAC
│   └── inference.py           # TFLite inference + demo fallback
├── web/                       # Next.js 15 App Router frontend (Farmer, Agronomist, Super Admin)
└── app/                       # Legacy Phase 1 static HTML/JS reference
```

## 5-Day Sprint Plan (Mon Dec 14 – Fri Dec 18)
| Day | Goal | Key Deliverables |
| :--- | :--- | :--- |
| **Mon (Dec 14)** | Repo & Data Setup | Scaffold repo, `.gitignore`, `treatment_advice.json`, web shell, download PlantVillage maize subset. |
| **Tue (Dec 15)** | Baseline Model & TFLite | Train MobileNetV2 (`ml/train.py`), evaluate confusion matrix, export `.tflite` (`ml/export_tflite.py`). |
| **Wed (Dec 16)** | Field Robustness & Inference | Fine-tune with real field photos; wire model inference into `app/app.js`. |
| **Thu (Dec 17)** | Map Logging & Edge Cases | Test GPS + Leaflet logging, low-confidence handling, lighting/background edge cases. |
| **Fri (Dec 18)** | Field Testing & Demo Prep | End-to-end field/photo testing, polish UI, freeze `main` for demo. |

## Quick Start

### 1. Run the Full-Stack App (FastAPI Backend + Next.js Frontend)

**Backend (Python 3.12 + FastAPI + SQLite):**
```powershell
cd ml
C:\Users\Abenezer\AppData\Local\Programs\Python\Python312\python.exe -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r ..\backend\requirements.txt
cd ..
uvicorn backend.main:app --reload --port 8000
```

**Frontend (Next.js App Router in `web/`):**
```powershell
cd web
npm install
npm run dev
```
Then open `http://localhost:3000`.
- Demo accounts seeded automatically:
  - **Farmer:** `farmer@maize.local` / `farmer123`
  - **Agronomist:** `agronomist@maize.local` / `agro123`
  - **Super Admin:** `admin@maize.local` / `admin123`

*(Legacy static reference in `app/` can still be served from the repo root with `python -m http.server 8000` -> `http://localhost:8000/app/`.)*

### 2. Set Up ML Training Environment
```bash
cd ml
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 3. Prepare Dataset & Train
Place your 4 class folders inside `data/raw/` (`Healthy/`, `Common_Rust/`, `Gray_Leaf_Spot/`, `Northern_Leaf_Blight/`), then run:
```bash
python train.py --data_dir ../data/raw --epochs 15
python export_tflite.py --model_path ./checkpoints/maize_mobilenetv2.keras --output_dir ./checkpoints
```
