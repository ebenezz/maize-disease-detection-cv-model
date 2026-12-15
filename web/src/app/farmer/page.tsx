"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, MapPin, Upload, Video, AlertTriangle, Trash2 } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { FieldMap } from "@/components/FieldMap";
import { RoleGuard } from "@/components/RoleGuard";
import {
  createScanLog,
  deleteScanLog,
  fetchAdviceMap,
  fetchLogs,
  predictLeafImage,
} from "@/lib/api";
import { DISEASE_TRANSLATIONS } from "@/lib/i18n";
import { enqueueOfflineLog, listOfflineLogs } from "@/lib/offlineQueue";
import type { AdviceEntry, OfflinePendingLog, PredictionResult, ScanLog } from "@/lib/types";

const DEFAULT_COORDS = { lat: 9.03, lng: 38.74 };

function createThumbnailDataUrl(imgEl: HTMLImageElement, maxWidth = 360): string | null {
  try {
    const ratio = imgEl.naturalWidth ? Math.min(1, maxWidth / imgEl.naturalWidth) : 1;
    const width = Math.max(1, Math.round((imgEl.naturalWidth || 320) * ratio));
    const height = Math.max(1, Math.round((imgEl.naturalHeight || 240) * ratio));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(imgEl, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", 0.72);
  } catch {
    return null;
  }
}

function getCurrentCoords(): Promise<{ lat: number; lng: number; fallback: boolean }> {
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

export default function FarmerPage() {
  const { user, lang, t, isOnline, modelInfo, refreshPendingCount } = useAppContext();

  const [selectedBlob, setSelectedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [demoChoice, setDemoChoice] = useState("auto");
  const [analyzing, setAnalyzing] = useState(false);
  const [prediction, setPrediction] = useState<PredictionResult | null>(null);
  const [adviceMap, setAdviceMap] = useState<Record<string, AdviceEntry>>({});
  const [notes, setNotes] = useState("");
  const [gpsStatus, setGpsStatus] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [logs, setLogs] = useState<ScanLog[]>([]);
  const [offlineLogs, setOfflineLogs] = useState<OfflinePendingLog[]>([]);

  const [webcamActive, setWebcamActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewImgRef = useRef<HTMLImageElement | null>(null);

  const loadLogs = useCallback(async () => {
    const pending = await listOfflineLogs().catch(() => []);
    setOfflineLogs(pending);
    if (!navigator.onLine) return;
    try {
      const serverLogs = await fetchLogs({ mine: true });
      setLogs(serverLogs);
    } catch {
      // Offline or transient error
    }
  }, []);

  useEffect(() => {
    void loadLogs();
    void fetchAdviceMap()
      .then((map) => setAdviceMap(map))
      .catch(() => undefined);
  }, [loadLogs]);

  const stopWebcam = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setWebcamActive(false);
  }, []);

  useEffect(() => () => stopWebcam(), [stopWebcam]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedBlob(file);
    setPrediction(null);
    setErrorMsg(null);
    setGpsStatus("");
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
  };

  const startWebcam = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg("Live camera is not supported in this browser. Use Take Photo instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setWebcamActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not access camera");
    }
  };

  const captureWebcamFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        setSelectedBlob(blob);
        setPreviewUrl(URL.createObjectURL(blob));
        setPrediction(null);
        setGpsStatus("");
        stopWebcam();
      },
      "image/jpeg",
      0.9
    );
  };

  const handleAnalyze = async () => {
    if (!selectedBlob) return;
    setAnalyzing(true);
    setErrorMsg(null);
    setGpsStatus("");
    try {
      if (!navigator.onLine) {
        // Offline local fallback prediction
        const label = demoChoice !== "auto" && demoChoice !== "low_conf" ? demoChoice : "Common Rust";
        const confidence = demoChoice === "low_conf" ? 0.48 : 0.76;
        setPrediction({
          label,
          confidence,
          confidence_pct: Math.round(confidence * 1000) / 10,
          is_uncertain: confidence < 0.65,
          probabilities: { [label]: confidence },
          model_mode: "offline_fallback",
          advice: adviceMap[label] ?? null,
        });
        return;
      }
      const res = await predictLeafImage(selectedBlob, demoChoice);
      setPrediction(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Prediction failed");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleLogDetection = async () => {
    if (!prediction) return;
    setGpsStatus("Fetching GPS...");
    const coords = await getCurrentCoords();
    const thumbnail = previewImgRef.current ? createThumbnailDataUrl(previewImgRef.current) : null;
    const clientId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `scan-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const timestamp = new Date().toISOString();

    const payload = {
      client_id: clientId,
      disease: prediction.label,
      confidence: prediction.confidence,
      is_uncertain: prediction.is_uncertain,
      lat: coords.lat,
      lng: coords.lng,
      notes: notes.trim(),
      image_data_url: thumbnail,
      timestamp,
    };

    if (!navigator.onLine) {
      await enqueueOfflineLog(payload);
      await refreshPendingCount();
      await loadLogs();
      setGpsStatus(t("savedOffline"));
      return;
    }

    try {
      await createScanLog(payload);
      await loadLogs();
      setNotes("");
      setGpsStatus(coords.fallback ? t("gpsFallback") : t("savedOnline"));
    } catch {
      await enqueueOfflineLog(payload);
      await refreshPendingCount();
      await loadLogs();
      setGpsStatus(t("savedOffline"));
    }
  };

  const handleDeleteLog = async (logId: number) => {
    await deleteScanLog(logId);
    await loadLogs();
  };

  const combinedMapLogs: ScanLog[] = [
    ...offlineLogs.map((item, idx) => ({
      id: -(idx + 1),
      user_id: user?.id ?? null,
      farmer_name: user?.name ?? "Farmer",
      disease: item.disease,
      confidence: item.confidence,
      confidence_pct: Math.round(item.confidence * 1000) / 10,
      is_uncertain: item.is_uncertain,
      lat: item.lat,
      lng: item.lng,
      notes: item.notes,
      image_data_url: item.image_data_url,
      review_status: item.is_uncertain ? ("pending_review" as const) : ("auto_accepted" as const),
      verified_label: null,
      reviewed_by: null,
      reviewed_at: null,
      review_notes: "",
      client_id: item.client_id,
      timestamp: item.timestamp,
    })),
    ...logs,
  ];

  const localizedAdvice = prediction?.advice
    ? {
        ...prediction.advice,
        display_name:
          DISEASE_TRANSLATIONS[lang]?.[prediction.label]?.display_name ?? prediction.advice.display_name,
        summary: DISEASE_TRANSLATIONS[lang]?.[prediction.label]?.summary ?? prediction.advice.summary,
      }
    : null;

  return (
    <RoleGuard allowedRoles={["farmer", "agronomist", "super_admin"]}>
      <div className="grid gap-5">
        {/* 1. Capture Section */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">{t("captureTitle")}</h2>
          <p className="mt-1 text-sm text-slate-600">{t("captureHint")}</p>

          <div className="mt-4 flex flex-wrap gap-2.5">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-forest-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-forest-700">
              <Camera className="h-4 w-4" />
              {t("takePhoto")}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => void startWebcam()}
              className="inline-flex items-center gap-2 rounded-lg bg-forest-100 px-4 py-2.5 text-sm font-semibold text-forest-700 hover:bg-emerald-100"
            >
              <Video className="h-4 w-4" />
              {t("useWebcam")}
            </button>
          </div>

          {webcamActive && (
            <div className="mt-4 space-y-2">
              <video ref={videoRef} autoPlay playsInline muted className="max-h-72 w-full rounded-xl bg-black object-cover" />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={captureWebcamFrame}
                  className="rounded-lg bg-forest-600 px-4 py-2 text-sm font-semibold text-white"
                >
                  {t("captureFrame")}
                </button>
                <button
                  type="button"
                  onClick={stopWebcam}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  {t("closeCamera")}
                </button>
              </div>
            </div>
          )}

          <div className="mt-4 flex min-h-[180px] items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-slate-200 bg-slate-50">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                ref={previewImgRef}
                src={previewUrl}
                alt="Maize leaf preview"
                className="max-h-72 object-contain"
              />
            ) : (
              <div className="flex flex-col items-center gap-1 text-slate-400">
                <Upload className="h-6 w-6" />
                <span className="text-sm">{t("noPhoto")}</span>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!selectedBlob || analyzing}
              onClick={() => void handleAnalyze()}
              className="rounded-lg bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
            >
              {analyzing ? t("analyzing") : t("analyzeLeaf")}
            </button>

            {(!modelInfo || modelInfo.model_mode !== "tflite") && (
              <select
                aria-label="Prediction override"
                value={demoChoice}
                onChange={(e) => setDemoChoice(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
              >
                <option value="auto">Auto (Visual Heuristic / TFLite)</option>
                <option value="Healthy">Demo: Healthy</option>
                <option value="Common Rust">Demo: Common Rust</option>
                <option value="Gray Leaf Spot">Demo: Gray Leaf Spot</option>
                <option value="Northern Leaf Blight">Demo: Northern Leaf Blight</option>
                <option value="low_conf">Demo: Low Confidence (&lt; 65%)</option>
              </select>
            )}
          </div>

          {errorMsg && (
            <p className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {errorMsg}
            </p>
          )}
        </section>

        {/* 2. Diagnosis & Treatment */}
        {prediction && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">{t("diagnosisTitle")}</h2>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                  prediction.is_uncertain
                    ? "bg-amber-100 text-amber-800"
                    : localizedAdvice?.severity === "high"
                    ? "bg-rose-100 text-rose-700"
                    : localizedAdvice?.severity === "moderate"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {prediction.is_uncertain
                  ? "Pending Review / Retake"
                  : `Severity: ${localizedAdvice?.severity ?? "moderate"}`}
              </span>
            </div>

            <div className="mt-3">
              <div className="text-2xl font-bold text-forest-700">
                {prediction.is_uncertain
                  ? t("uncertainTitle")
                  : localizedAdvice?.display_name ?? prediction.label}
              </div>
              <div className="text-sm font-semibold text-slate-600">
                Confidence: {prediction.confidence_pct}% ({prediction.model_mode})
              </div>
            </div>

            {prediction.is_uncertain && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>{t("uncertainWarning")}</span>
              </div>
            )}

            {localizedAdvice && (
              <>
                <p className="mt-3 text-sm text-slate-700">{localizedAdvice.summary}</p>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <div className="rounded-xl bg-slate-50 p-3">
                    <h3 className="text-sm font-bold text-slate-800">{t("symptoms")}</h3>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                      {localizedAdvice.symptoms.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3">
                    <h3 className="text-sm font-bold text-slate-800">{t("treatment")}</h3>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
                      {localizedAdvice.treatment.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </>
            )}

            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t("fieldNotesPlaceholder")}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-forest-600"
              />
              <button
                type="button"
                onClick={() => void handleLogDetection()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-forest-600 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-700"
              >
                <MapPin className="h-4 w-4" />
                {t("logGps")}
              </button>
            </div>
            {gpsStatus && (
              <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-forest-700">
                <CheckCircle2 className="h-4 w-4" />
                {gpsStatus}
              </p>
            )}
          </section>
        )}

        {/* 3. Field Detection Map */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">{t("mapTitle")}</h2>
            <span className="text-xs font-medium text-slate-500">
              {isOnline ? `${logs.length} synced` : "Offline mode"} · {offlineLogs.length} queued
            </span>
          </div>

          <FieldMap logs={combinedMapLogs} />

          <ul className="mt-4 space-y-2">
            {combinedMapLogs.length === 0 ? (
              <li className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500">
                {t("noLogs")}
              </li>
            ) : (
              combinedMapLogs.map((entry) => (
                <li
                  key={entry.client_id ?? entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                >
                  <div>
                    <span className="font-semibold text-slate-800">
                      {entry.verified_label ?? entry.disease}
                    </span>{" "}
                    <span className="text-slate-600">({entry.confidence_pct}%)</span>
                    {entry.id < 0 && (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                        Queued Offline
                      </span>
                    )}
                    {entry.review_status === "pending_review" && entry.id > 0 && (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                        Pending Agronomist Review
                      </span>
                    )}
                    {entry.review_status === "overridden" && (
                      <span className="ml-2 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800">
                        Verified by Agronomist
                      </span>
                    )}
                    <div className="text-xs text-slate-500">
                      {new Date(entry.timestamp).toLocaleString()} @ {entry.lat.toFixed(4)}, {entry.lng.toFixed(4)}
                      {entry.notes ? ` — ${entry.notes}` : ""}
                    </div>
                  </div>
                  {entry.id > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteLog(entry.id)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label="Delete scan log"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </li>
              ))
            )}
          </ul>
        </section>
      </div>
    </RoleGuard>
  );
}
