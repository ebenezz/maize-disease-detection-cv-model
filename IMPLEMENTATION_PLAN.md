# Maize Leaf Doctor — Implementation Plan

**Goal:** Complete all **Farmer** and **Super Admin** features by **Wednesday, Dec 16**, leaving **Thursday, Dec 17 – Friday, Dec 18** for field testing, edge-case validation, and demo polish.

---

## 1. System Actors
- **Farmer / Field Scout (Primary):** Captures leaf photos via phone/laptop browser, views AI diagnosis and treatment advice, and logs GPS-tagged detections on the map.
- **Super Admin (Monitoring & Management):** Monitors field scan analytics, filters detections on the map/table, exports CSV/JSON reports, manages treatment advice, and inspects model status.
- **Agronomist *(Phase 2 / Post-Friday FYP)*:** Reviews low-confidence scans and verifies labels for model retraining.

---

## 2. Chosen Tech Stack
| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | HTML5 / CSS3 / Vanilla JS + Leaflet.js | Mobile-first web app with rear-camera capture, live webcam, and interactive field map (zero build step). |
| **Backend API** | FastAPI (Python) + Uvicorn | Serves `POST /predict`, `GET/POST/DELETE /logs`, `GET/PUT /advice`, `GET /model-info`, and static `app/` files. |
| **Database** | SQLite *(upgradeable to PostgreSQL)* | Persists scan logs, GPS coordinates, timestamps, and treatment advice across devices. |
| **ML Pipeline** | TensorFlow 2.18 (MobileNetV2) → TFLite (`float16`) | Transfer learning on 4 maize classes with field-oriented augmentation. |
| **Environment** | `uv` + Python 3.12 (`ml/.venv`) | Isolated dependency management for ML and FastAPI. |

---

## 3. Complete Feature Checklist (No Features Dropped)

### Farmer View
- [x] Phone rear-camera capture (`capture="environment"`), live browser webcam (`getUserMedia`), and file upload
- [x] 4-class maize disease classification (`Healthy`, `Common Rust`, `Gray Leaf Spot`, `Northern Leaf Blight`) + confidence %
- [x] Low-confidence guardrail (`< 65%` → *"Uncertain — retake photo in better natural light"*)
- [x] Severity badge, key symptoms, and actionable treatment/prevention advice
- [x] One-tap GPS + timestamp logging onto an interactive Leaflet/OpenStreetMap map (with fallback coordinates)

### Super Admin View
- [ ] Role switcher (`Farmer` ↔ `Super Admin`) with optional demo passcode
- [ ] Analytics summary cards: **Total Scans**, **Healthy vs. Diseased**, **Uncertain Scans**, **Most Common Disease**
- [ ] Filterable detection log table + synchronized Leaflet map filter (filter by disease class / uncertain status, delete/clear controls)
- [ ] One-click **CSV / JSON export** of all field detections
- [ ] **Treatment Advice Manager** (view and edit symptoms/treatment steps)
- [ ] **Model Status Panel** (active model version, classes, confidence threshold, validation accuracy / confusion matrix)

---

## 4. Step-by-Step Implementation Plan

### Step 1 — Repo, Environment & Dataset Setup *(Mon, Dec 14)*
1. Verify scaffolded files (`.gitignore`, `README.md`, `data/treatment_advice.json`, `ml/`, `app/`, `pyproject.toml`).
2. Confirm `ml/.venv` (Python 3.12) has all ML dependencies installed (`tensorflow`, `scikit-learn`, `pillow`, `matplotlib`, `numpy`).
3. Download the PlantVillage maize subset into `data/raw/` with 4 folders:
   - `data/raw/Healthy/`
   - `data/raw/Common_Rust/`
   - `data/raw/Gray_Leaf_Spot/`
   - `data/raw/Northern_Leaf_Blight/`
4. Make the initial `git commit` and push to `origin/main`.

### Step 2 — Super Admin Dashboard in Frontend *(Mon, Dec 14)*
1. Add a **Role Switcher** (`Farmer` / `Super Admin`) in `app/index.html` (with optional lightweight passcode prompt).
2. Build the **Super Admin** panel in `app/index.html`, `app/styles.css`, and `app/app.js`:
   - Summary metric cards (Total Scans, Healthy vs. Diseased, Uncertain count, Top Disease).
   - Disease filter dropdown synced with both the detection log table and Leaflet map markers.
   - Row-level delete and "Clear All" controls.
   - **Export CSV** and **Export JSON** buttons.
   - **Treatment Advice Editor** (view/update recommendations).
   - **Model Status Card** (model name, confidence threshold `65%`, class list, validation accuracy).

### Step 3 — FastAPI + SQLite Backend *(Tue, Dec 15)*
1. Add `fastapi`, `uvicorn`, and `python-multipart` to `ml/requirements.txt` and install into `ml/.venv`.
2. Create `backend/main.py` and `backend/db.py`:
   - Initialize SQLite (`data/maize_logs.db`) with `scan_logs` table (`id`, `disease`, `confidence`, `is_uncertain`, `lat`, `lng`, `timestamp`).
   - `POST /predict`: Accepts uploaded leaf image, preprocesses to `224x224`, runs `.tflite` inference, applies `< 0.65` threshold, returns `{ label, confidence, is_uncertain, advice }`.
   - `GET /logs`, `POST /logs`, `DELETE /logs/{id}`, `DELETE /logs`: Persists and manages field logs.
   - `GET /advice`, `PUT /advice/{disease}`: Reads/updates `data/treatment_advice.json`.
   - `GET /model-info`: Returns active model metadata and threshold.
   - Serve `app/` as static files so phone and desktop browsers can access everything on one port.

### Step 4 — Train Baseline MobileNetV2 & Export TFLite *(Tue, Dec 15)*
1. Run `ml/train.py --data_dir ../data/raw --epochs 15` to train MobileNetV2 with field-oriented augmentation.
2. Inspect `ml/checkpoints/confusion_matrix.png` and classification report.
3. Run `ml/export_tflite.py --model_path ./checkpoints/maize_mobilenetv2.keras --output_dir ./checkpoints` to generate `maize_mobilenetv2.tflite` and verify inference.

### Step 5 — End-to-End Integration & Feature Freeze *(Wed, Dec 16)*
1. Add real-world/field maize leaf photos to `data/raw/` and fine-tune `ml/train.py` for better background/lighting robustness.
2. Connect `app/app.js` to FastAPI (`POST /predict`, `/logs`, `/advice`, `/model-info`), keeping Demo Mode as a fallback toggle.
3. Verify every **Farmer** and **Super Admin** feature works end-to-end with the real `.tflite` model.
4. **Feature Freeze:** Commit and tag/checkpoint by end of Wednesday.

### Step 6 — Testing & Edge Cases *(Thu, Dec 17)*
1. Test on a phone browser (over HTTPS / `ngrok` / local network) using rear camera + real GPS.
2. Test lighting, shadows, cluttered backgrounds, and non-leaf images to verify low-confidence rejection (`< 65%`).
3. Verify Super Admin filtering, CSV/JSON export, and advice updates persist across page reloads.

### Step 7 — Demo Prep & Final Freeze *(Fri, Dec 18)*
1. Update `README.md` with final setup steps, screenshots, and model accuracy metrics.
2. Rehearse the 3-minute **Farmer → Super Admin** demo flow.
3. Freeze `main` for the Friday demo.

---

## 5. Phase 2 — Post-Friday FYP Enhancements
- **Authentication & RBAC:** Real login/JWT roles for Farmer, Agronomist, and Super Admin.
- **Agronomist Review Queue:** Flag uncertain scans for expert verification and dataset retraining.
- **PostgreSQL Migration:** Move from SQLite to PostgreSQL/PostGIS for multi-user deployment.
- **Offline PWA Sync:** Cache scans in `IndexedDB` when offline and sync automatically when reconnected.
- **Multi-Language Support:** Localize disease names and treatment advice for regional farmers.
