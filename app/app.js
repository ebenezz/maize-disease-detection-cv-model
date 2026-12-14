const CONFIDENCE_THRESHOLD = 0.65;
const STORAGE_KEY = "maize_leaf_doctor_logs_v1";
const DEFAULT_COORDS = { lat: 9.03, lng: 38.74 }; // Fallback if GPS is unavailable

const FALLBACK_ADVICE = {
  "Healthy": {
    display_name: "Healthy",
    severity: "none",
    summary: "Leaf appears healthy with uniform green coloration.",
    symptoms: ["Uniform green leaf blade", "No necrotic lesions or rust pustules"],
    treatment: ["No chemical treatment needed.", "Continue routine scouting every 5-7 days."]
  },
  "Common Rust": {
    display_name: "Common Rust",
    severity: "moderate",
    summary: "Fungal infection producing small, cinnamon-brown pustules on leaf surfaces.",
    symptoms: ["Elongated cinnamon-brown pustules", "Powdery rust-colored spores"],
    treatment: ["Monitor spread; spray recommended fungicide only if severe on young plants.", "Plant resistant hybrids next season."]
  },
  "Gray Leaf Spot": {
    display_name: "Gray Leaf Spot",
    severity: "high",
    summary: "Fungal disease causing rectangular gray-to-tan lesions bounded by leaf veins.",
    symptoms: ["Narrow rectangular gray-to-tan lesions", "Lesions restricted by parallel veins"],
    treatment: ["Apply foliar fungicide if lesions reach ear leaf before grain fill.", "Rotate crops and manage infected residue."]
  },
  "Northern Leaf Blight": {
    display_name: "Northern Leaf Blight",
    severity: "high",
    summary: "Fungal disease forming long, cigar-shaped gray-green to tan lesions.",
    symptoms: ["Large cigar-shaped gray-green/tan lesions", "Dark spore growth in humid weather"],
    treatment: ["Apply labeled fungicide early if upper leaves are affected.", "Use resistant varieties and crop rotation."]
  }
};

let adviceData = FALLBACK_ADVICE;
let activeStream = null;
let lastPrediction = null;
let map = null;
let markersLayer = null;

const el = {
  cameraFileInput: document.getElementById("cameraFileInput"),
  toggleWebcamBtn: document.getElementById("toggleWebcamBtn"),
  liveCameraWrap: document.getElementById("liveCameraWrap"),
  webcamVideo: document.getElementById("webcamVideo"),
  snapPhotoBtn: document.getElementById("snapPhotoBtn"),
  stopWebcamBtn: document.getElementById("stopWebcamBtn"),
  leafPreview: document.getElementById("leafPreview"),
  previewPlaceholder: document.getElementById("previewPlaceholder"),
  analyzeBtn: document.getElementById("analyzeBtn"),
  demoClassSelect: document.getElementById("demoClassSelect"),
  resultCard: document.getElementById("resultCard"),
  severityPill: document.getElementById("severityPill"),
  diseaseName: document.getElementById("diseaseName"),
  confidenceText: document.getElementById("confidenceText"),
  lowConfidenceWarning: document.getElementById("lowConfidenceWarning"),
  diseaseSummary: document.getElementById("diseaseSummary"),
  symptomsList: document.getElementById("symptomsList"),
  treatmentList: document.getElementById("treatmentList"),
  logLocationBtn: document.getElementById("logLocationBtn"),
  gpsStatus: document.getElementById("gpsStatus"),
  clearLogsBtn: document.getElementById("clearLogsBtn"),
  logList: document.getElementById("logList"),
  captureCanvas: document.getElementById("captureCanvas")
};

async function loadTreatmentAdvice() {
  try {
    const res = await fetch("../data/treatment_advice.json");
    if (res.ok) {
      adviceData = await res.json();
    }
  } catch {
    // Keep FALLBACK_ADVICE when opened directly without a local server
  }
}

function showPreviewImage(src) {
  el.leafPreview.src = src;
  el.leafPreview.classList.remove("hidden");
  el.previewPlaceholder.classList.add("hidden");
  el.analyzeBtn.disabled = false;
}

el.cameraFileInput.addEventListener("change", (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => showPreviewImage(reader.result);
  reader.readAsDataURL(file);
});

el.toggleWebcamBtn.addEventListener("click", async () => {
  if (!navigator.mediaDevices?.getUserMedia) {
    alert("Live camera is not supported in this browser. Use 'Take Photo' instead.");
    return;
  }
  try {
    activeStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false
    });
    el.webcamVideo.srcObject = activeStream;
    el.liveCameraWrap.classList.remove("hidden");
  } catch (err) {
    alert(`Could not access camera: ${err.message}`);
  }
});

function stopWebcam() {
  if (activeStream) {
    activeStream.getTracks().forEach((track) => track.stop());
    activeStream = null;
  }
  el.liveCameraWrap.classList.add("hidden");
}

el.stopWebcamBtn.addEventListener("click", stopWebcam);

el.snapPhotoBtn.addEventListener("click", () => {
  const video = el.webcamVideo;
  if (!video.videoWidth) return;
  el.captureCanvas.width = video.videoWidth;
  el.captureCanvas.height = video.videoHeight;
  const ctx = el.captureCanvas.getContext("2d");
  ctx.drawImage(video, 0, 0);
  showPreviewImage(el.captureCanvas.toDataURL("image/jpeg", 0.9));
  stopWebcam();
});

/**
 * Inference hook:
 * Replace this demo implementation with TF.js / TFLite-Web inference on Day 3.
 */
async function predictLeaf(_imageEl) {
  const classes = Object.keys(adviceData);
  const choice = el.demoClassSelect.value;

  if (choice === "low_conf") {
    return { label: "Common Rust", confidence: 0.48 };
  }
  if (choice !== "auto" && adviceData[choice]) {
    return { label: choice, confidence: 0.91 };
  }
  const randomLabel = classes[Math.floor(Math.random() * classes.length)];
  const randomConf = 0.78 + Math.random() * 0.2;
  return { label: randomLabel, confidence: randomConf };
}

function renderList(listEl, items) {
  listEl.innerHTML = "";
  for (const item of items) {
    const li = document.createElement("li");
    li.textContent = item;
    listEl.appendChild(li);
  }
}

el.analyzeBtn.addEventListener("click", async () => {
  const prediction = await predictLeaf(el.leafPreview);
  lastPrediction = prediction;

  const info = adviceData[prediction.label];
  const pct = (prediction.confidence * 100).toFixed(1);
  const isUncertain = prediction.confidence < CONFIDENCE_THRESHOLD;

  el.resultCard.classList.remove("hidden");
  el.diseaseName.textContent = isUncertain ? "Uncertain Result" : info.display_name;
  el.confidenceText.textContent = `Confidence: ${pct}%`;

  el.severityPill.className = "severity-pill";
  if (isUncertain) {
    el.severityPill.textContent = "Retake";
    el.severityPill.classList.add("moderate");
  } else {
    el.severityPill.textContent = `Severity: ${info.severity}`;
    if (info.severity === "high" || info.severity === "moderate") {
      el.severityPill.classList.add(info.severity);
    }
  }

  el.lowConfidenceWarning.classList.toggle("hidden", !isUncertain);
  el.diseaseSummary.textContent = info.summary;
  renderList(el.symptomsList, info.symptoms);
  renderList(el.treatmentList, info.treatment);
  el.gpsStatus.textContent = "";
});

function initMap() {
  if (typeof L === "undefined") return;
  map = L.map("fieldMap").setView([DEFAULT_COORDS.lat, DEFAULT_COORDS.lng], 6);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors"
  }).addTo(map);
  markersLayer = L.layerGroup().addTo(map);
  renderLogs();
}

function getLogs() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveLogs(logs) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(logs));
}

function renderLogs() {
  const logs = getLogs();
  el.logList.innerHTML = "";
  if (markersLayer) markersLayer.clearLayers();

  if (logs.length === 0) {
    const empty = document.createElement("li");
    empty.textContent = "No field detections logged yet.";
    el.logList.appendChild(empty);
    return;
  }

  for (const entry of logs) {
    const li = document.createElement("li");
    li.textContent = `${entry.label} (${entry.confidencePct}%) — ${entry.timestamp} @ ${entry.lat.toFixed(4)}, ${entry.lng.toFixed(4)}`;
    el.logList.appendChild(li);

    if (markersLayer && typeof L !== "undefined") {
      const marker = L.marker([entry.lat, entry.lng]).bindPopup(
        `<strong>${entry.label}</strong><br/>Confidence: ${entry.confidencePct}%<br/>${entry.timestamp}`
      );
      markersLayer.addLayer(marker);
    }
  }

  const latest = logs[0];
  if (map && latest) {
    map.setView([latest.lat, latest.lng], 13);
  }
}

function getCurrentCoords() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve({ ...DEFAULT_COORDS, fallback: true });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, fallback: false }),
      () => resolve({ ...DEFAULT_COORDS, fallback: true }),
      { enableHighAccuracy: true, timeout: 6000 }
    );
  });
}

el.logLocationBtn.addEventListener("click", async () => {
  if (!lastPrediction) return;
  el.gpsStatus.textContent = "Fetching GPS location...";
  const coords = await getCurrentCoords();
  const logs = getLogs();
  logs.unshift({
    label: lastPrediction.label,
    confidencePct: (lastPrediction.confidence * 100).toFixed(1),
    timestamp: new Date().toLocaleString(),
    lat: coords.lat,
    lng: coords.lng
  });
  saveLogs(logs);
  renderLogs();
  el.gpsStatus.textContent = coords.fallback
    ? "GPS unavailable — logged using default map coordinates."
    : "Logged with GPS coordinates.";
});

el.clearLogsBtn.addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEY);
  renderLogs();
});

await loadTreatmentAdvice();
initMap();
