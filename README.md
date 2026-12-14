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
└── app/
    ├── index.html             # Camera capture + diagnosis + Leaflet map
    ├── styles.css             # Outdoor-readable, mobile-first styling
    └── app.js                 # Camera, geolocation, localStorage log, inference hook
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

### 1. Run the Web App (Demo Mode works immediately)
Serve the repository root with any static HTTP server (needed so `fetch('../data/treatment_advice.json')` works):
```bash
python3 -m http.server 8000
```
Then open `http://localhost:8000/app/` in your browser (or use HTTPS / `ngrok` / local IP for phone camera + GPS testing).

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
