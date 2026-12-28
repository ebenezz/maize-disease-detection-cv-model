"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  Leaf,
  Loader2,
  MapPin,
  Printer,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CustomSelect } from "@/components/CustomSelect";
import { FieldMap } from "@/components/FieldMap";
import { ImageLightbox } from "@/components/ImageLightbox";
import { RoleGuard } from "@/components/RoleGuard";
import {
  createScanLog,
  deleteScanLog,
  fetchAdviceMap,
  fetchLogs,
  predictLeafImage,
} from "@/lib/api";
import { DISEASE_TRANSLATIONS } from "@/lib/i18n";
import { validateLeafBlob } from "@/lib/leafValidation";
import { enqueueOfflineLog, listOfflineLogs } from "@/lib/offlineQueue";
import { buildDiagnosisSpeechScript, speakText, stopSpeaking } from "@/lib/speech";
import { useTranslatedMap } from "@/lib/useTranslate";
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
  const { user, lang, t, isOnline, modelInfo, refreshPendingCount, showToast } = useAppContext();

  const [selectedBlob, setSelectedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [demoChoice, setDemoChoice] = useState("auto");
  const [analyzing, setAnalyzing] = useState(false);
  const [prediction, setPrediction] = useState<PredictionResult | null>(null);
  const [adviceMap, setAdviceMap] = useState<Record<string, AdviceEntry>>({});
  const [plotName, setPlotName] = useState("");
  const [notes, setNotes] = useState("");
  const [gpsStatus, setGpsStatus] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [logs, setLogs] = useState<ScanLog[]>([]);
  const [offlineLogs, setOfflineLogs] = useState<OfflinePendingLog[]>([]);
  const [deleteLogId, setDeleteLogId] = useState<number | null>(null);
  const [lightbox, setLightbox] = useState<{ src: string; caption: string } | null>(null);

  const [webcamActive, setWebcamActive] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewImgRef = useRef<HTMLImageElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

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
    if (typeof window !== "undefined") {
      setAutoSpeak(localStorage.getItem("maize_auto_speak") === "true");
    }
    return () => stopSpeaking();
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

  const runUploadLeafPrecheck = useCallback(
    async (blob: Blob) => {
      if (demoChoice !== "auto") return;
      const check = await validateLeafBlob(blob);
      if (!check.isValid && check.reason) {
        setPrediction({
          label: "Not a Maize Leaf",
          confidence: 0,
          confidence_pct: 0,
          is_uncertain: true,
          is_valid_leaf: false,
          rejection_reason: check.reason,
          probabilities: {},
          model_mode: "upload_precheck",
          advice: null,
        });
        showToast(t("notALeafTitle"), "error");
      }
    },
    [demoChoice, showToast, t]
  );

  const applySelectedFile = (file: File | undefined) => {
    if (!file) return;
    setSelectedBlob(file);
    setPrediction(null);
    setErrorMsg(null);
    setGpsStatus("");
    setPreviewUrl(URL.createObjectURL(file));
    void runUploadLeafPrecheck(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    applySelectedFile(e.target.files?.[0]);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      applySelectedFile(file);
    }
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
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      });
    } catch (err) {
      setErrorMsg(`Could not access camera: ${err instanceof Error ? err.message : "Permission denied"}`);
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
        setPrediction(null);
        setErrorMsg(null);
        setPreviewUrl(URL.createObjectURL(blob));
        stopWebcam();
        void runUploadLeafPrecheck(blob);
      },
      "image/jpeg",
      0.9
    );
  };

  const speakDiagnosis = useCallback(
    (
      result: PredictionResult,
      advice: AdviceEntry | null,
      dynamicTranslator?: (s: string) => string
    ) => {
      const staticTr = DISEASE_TRANSLATIONS[lang]?.[result.label];
      const tr = dynamicTranslator ?? ((s: string) => s);
      const localized = advice
        ? {
            ...advice,
            display_name: staticTr?.display_name ?? tr(advice.display_name),
            summary: staticTr?.summary ?? tr(advice.summary),
            symptoms: staticTr?.symptoms ?? advice.symptoms.map(tr),
            treatment: staticTr?.treatment ?? advice.treatment.map(tr),
          }
        : null;
      const script = buildDiagnosisSpeechScript(
        {
          ...result,
          rejection_reason: result.rejection_reason ? tr(result.rejection_reason) : null,
        },
        localized,
        t("uncertainWarning"),
        lang
      );
      speakText(script, lang, {
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
        onError: (msg) => {
          setIsSpeaking(false);
          showToast(msg, "error");
        },
      });
    },
    [lang, showToast, t]
  );

  const toggleAutoSpeak = () => {
    setAutoSpeak((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        localStorage.setItem("maize_auto_speak", String(next));
      }
      return next;
    });
  };

  const handleAnalyze = async () => {
    if (!selectedBlob) return;
    stopSpeaking();
    setIsSpeaking(false);
    setAnalyzing(true);
    setErrorMsg(null);
    setGpsStatus("");
    try {
      if (!navigator.onLine) {
        if (demoChoice === "auto") {
          const check = await validateLeafBlob(selectedBlob);
          if (!check.isValid) {
            const invalidRes: PredictionResult = {
              label: "Not a Maize Leaf",
              confidence: 0,
              confidence_pct: 0,
              is_uncertain: true,
              is_valid_leaf: false,
              rejection_reason: check.reason,
              probabilities: {},
              model_mode: "offline_precheck",
              advice: null,
            };
            setPrediction(invalidRes);
            if (autoSpeak) speakDiagnosis(invalidRes, null);
            return;
          }
        }
        const label = demoChoice !== "auto" && demoChoice !== "low_conf" ? demoChoice : "Common Rust";
        const confidence = demoChoice === "low_conf" ? 0.48 : 0.76;
        const offlineResult: PredictionResult = {
          label,
          confidence,
          confidence_pct: Math.round(confidence * 1000) / 10,
          is_uncertain: confidence < 0.65,
          probabilities: { [label]: confidence },
          model_mode: "offline_fallback",
          advice: adviceMap[label] ?? null,
        };
        setPrediction(offlineResult);
        if (autoSpeak) speakDiagnosis(offlineResult, offlineResult.advice);
        return;
      }
      const res = await predictLeafImage(selectedBlob, demoChoice);
      setPrediction(res);
      if (autoSpeak) speakDiagnosis(res, res.advice);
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
      plot_name: plotName.trim(),
      notes: notes.trim(),
      image_data_url: thumbnail,
      timestamp,
    };

    if (!navigator.onLine) {
      await enqueueOfflineLog(payload);
      await refreshPendingCount();
      await loadLogs();
      setGpsStatus(t("savedOffline"));
      showToast("Saved offline — will sync automatically when online.", "info");
      return;
    }

    try {
      await createScanLog(payload);
      await loadLogs();
      setNotes("");
      setGpsStatus(coords.fallback ? t("gpsFallback") : t("savedOnline"));
      showToast("Detection logged on field map.", "success");
    } catch {
      await enqueueOfflineLog(payload);
      await refreshPendingCount();
      await loadLogs();
      setGpsStatus(t("savedOffline"));
      showToast("Saved offline — will sync automatically when online.", "info");
    }
  };

  const handleDeleteLog = async (logId: number) => {
    await deleteScanLog(logId);
    showToast("Scan removed.", "info");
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
      plot_name: item.plot_name ?? "",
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

  const staticAdviceTr = prediction ? DISEASE_TRANSLATIONS[lang]?.[prediction.label] : undefined;
  const dynamicTextsToTranslate = [
    ...(prediction?.rejection_reason ? [prediction.rejection_reason] : []),
    ...(prediction?.advice && !staticAdviceTr
      ? [
          prediction.advice.display_name,
          prediction.advice.summary,
          ...prediction.advice.symptoms,
          ...prediction.advice.treatment,
        ]
      : []),
    ...logs.slice(0, 6).flatMap((l) => [l.notes, l.review_notes]),
  ];
  const trDynamic = useTranslatedMap(dynamicTextsToTranslate, lang);

  const localizedAdvice = prediction?.advice
    ? {
        ...prediction.advice,
        display_name:
          staticAdviceTr?.display_name ?? trDynamic(prediction.advice.display_name),
        summary: staticAdviceTr?.summary ?? trDynamic(prediction.advice.summary),
        symptoms:
          staticAdviceTr?.symptoms ?? prediction.advice.symptoms.map((s) => trDynamic(s)),
        treatment:
          staticAdviceTr?.treatment ?? prediction.advice.treatment.map((s) => trDynamic(s)),
      }
    : null;

  return (
    <RoleGuard allowedRoles={["farmer"]}>
      <div className="space-y-6">
        {/* Top Bento Workspace */}
        <div className="grid gap-6 xl:grid-cols-12">
          {/* Left: Botanical Leaf Scanner Stage */}
          <section className="glass-card flex flex-col justify-between rounded-3xl p-6 xl:col-span-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold tracking-tight text-slate-900">{t("scannerTitle")}</h2>
                  <p className="text-xs text-slate-500">{t("captureHint")}</p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-forest-100 px-3 py-1 text-xs font-semibold text-forest-700">
                  <Sparkles className="h-3.5 w-3.5" />
                  {analyzing ? "Scanning..." : modelInfo?.model_mode === "tflite" ? "TFLite Live" : "Ready"}
                </span>
              </div>

              {/* Scanner Viewport (supports drag-and-drop & click-to-upload) */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                className={`relative mt-5 flex min-h-[280px] items-center justify-center overflow-hidden rounded-3xl border bg-gradient-to-br from-forest-50 via-white to-forest-100/70 p-4 transition ${
                  dragOver ? "border-forest-600 ring-2 ring-forest-500/40" : "border-forest-100"
                }`}
              >
                {/* Corner Reticle Brackets */}
                <span className="pointer-events-none absolute left-4 top-4 h-6 w-6 rounded-tl-xl border-l-2 border-t-2 border-forest-600/50" />
                <span className="pointer-events-none absolute right-4 top-4 h-6 w-6 rounded-tr-xl border-r-2 border-t-2 border-forest-600/50" />
                <span className="pointer-events-none absolute bottom-4 left-4 h-6 w-6 rounded-bl-xl border-b-2 border-l-2 border-forest-600/50" />
                <span className="pointer-events-none absolute bottom-4 right-4 h-6 w-6 rounded-br-xl border-b-2 border-r-2 border-forest-600/50" />

                {webcamActive ? (
                  <div className="relative w-full space-y-3">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="max-h-72 w-full rounded-2xl bg-black object-cover"
                    />
                    <div className="flex justify-center gap-2">
                      <button
                        type="button"
                        onClick={captureWebcamFrame}
                        className="rounded-full bg-forest-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-forest-700"
                      >
                        {t("captureFrame")}
                      </button>
                      <button
                        type="button"
                        onClick={stopWebcam}
                        className="rounded-full border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                      >
                        {t("closeCamera")}
                      </button>
                    </div>
                  </div>
                ) : previewUrl ? (
                  <div className="relative flex w-full items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      ref={previewImgRef}
                      src={previewUrl}
                      alt="Maize leaf preview"
                      className="max-h-72 rounded-2xl object-contain shadow-md"
                    />
                    {analyzing && (
                      <div className="animate-scan-line pointer-events-none absolute left-4 right-4 h-0.5 bg-gradient-to-r from-transparent via-forest-500 to-transparent shadow-[0_0_12px_#40916c]" />
                    )}
                    {prediction && !analyzing && (
                      <div className="absolute bottom-2 right-2 rounded-2xl border border-white/80 bg-white/90 px-3.5 py-2 shadow-md backdrop-blur-md">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Confidence
                        </div>
                        <div className="text-base font-bold text-forest-700">
                          {prediction.confidence_pct}%
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="flex flex-col items-center gap-2 text-center text-slate-400 transition hover:text-forest-700"
                  >
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white shadow-sm">
                      <Upload className="h-6 w-6 text-forest-600" />
                    </div>
                    <span className="text-sm font-medium text-slate-600">{t("noPhoto")}</span>
                    <span className="text-xs text-slate-400">
                      Drag &amp; drop a leaf image here, or click to upload
                    </span>
                  </button>
                )}
              </div>

              {/* Photo Quality Pills */}
              <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-medium text-forest-800">
                {[
                  "1 leaf filling frame",
                  "Even daylight, no shadows",
                  "Hold 15–20 cm away",
                ].map((tip) => (
                  <span
                    key={tip}
                    className="inline-flex items-center gap-1 rounded-full bg-forest-50 px-3 py-1"
                  >
                    <CheckCircle2 className="h-3 w-3 text-forest-600" />
                    {tip}
                  </span>
                ))}
              </div>
            </div>

            {/* Pill Action Bar */}
            <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-forest-700 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-forest-800 sm:w-auto">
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

                <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-5 py-2.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 sm:w-auto">
                  <Upload className="h-4 w-4 text-forest-600" />
                  {t("uploadPhoto")}
                  <input
                    ref={galleryInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => void startWebcam()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-5 py-2.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 sm:w-auto"
                >
                  <Video className="h-4 w-4 text-forest-600" />
                  {t("useWebcam")}
                </button>

                <button
                  type="button"
                  disabled={!selectedBlob || analyzing}
                  onClick={() => void handleAnalyze()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-amber-600 px-6 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-700 disabled:opacity-50 sm:ml-auto sm:w-auto"
                >
                  {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {analyzing ? t("analyzing") : t("analyzeLeaf")}
                </button>
              </div>

              {(!modelInfo || modelInfo.model_mode !== "tflite") && (
                <CustomSelect
                  ariaLabel="Prediction override"
                  value={demoChoice}
                  onChange={setDemoChoice}
                  options={[
                    { value: "auto", label: "Auto (Visual Heuristic / TFLite)" },
                    { value: "Healthy", label: "Demo: Healthy" },
                    { value: "Common Rust", label: "Demo: Common Rust" },
                    { value: "Gray Leaf Spot", label: "Demo: Gray Leaf Spot" },
                    { value: "Northern Leaf Blight", label: "Demo: Northern Leaf Blight" },
                    { value: "low_conf", label: "Demo: Low Confidence (< 65%)" },
                  ]}
                />
              )}

              {errorMsg && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {errorMsg}
                </p>
              )}
            </div>
          </section>

          {/* Right: Plant Health Bento + Recent Updates */}
          <div className="space-y-6 xl:col-span-6">
            {prediction ? (
              <section className="glass-card rounded-3xl p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">{t("diagnosisTitle")}</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (isSpeaking) {
                          stopSpeaking();
                          setIsSpeaking(false);
                        } else {
                          speakDiagnosis(prediction, prediction.advice, trDynamic);
                        }
                      }}
                      className={`print:hidden inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                        isSpeaking
                          ? "bg-forest-600 text-white shadow-sm ring-2 ring-forest-500/30"
                          : "border border-slate-200 bg-white text-slate-700 hover:bg-forest-50 hover:text-forest-700"
                      }`}
                    >
                      {isSpeaking ? (
                        <VolumeX className="h-3.5 w-3.5 animate-pulse" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5 text-forest-600" />
                      )}
                      {isSpeaking ? t("stopReading") : t("readAloud")}
                    </button>
                    <button
                      type="button"
                      onClick={toggleAutoSpeak}
                      aria-pressed={autoSpeak}
                      className={`print:hidden inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                        autoSpeak
                          ? "border-forest-600 bg-forest-50 text-forest-700"
                          : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                      }`}
                    >
                      {t("autoSpeak")}: {autoSpeak ? "ON" : "OFF"}
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="print:hidden inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Print
                    </button>
                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase ${
                        prediction.is_valid_leaf === false
                          ? "bg-rose-100 text-rose-700"
                          : prediction.is_uncertain
                            ? "bg-amber-100 text-amber-800"
                            : localizedAdvice?.severity === "high"
                              ? "bg-rose-100 text-rose-700"
                              : localizedAdvice?.severity === "moderate"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-forest-100 text-forest-700"
                      }`}
                    >
                      {prediction.is_valid_leaf === false
                        ? t("notALeafTitle")
                        : prediction.is_uncertain
                          ? "Needs Review"
                          : `${localizedAdvice?.severity ?? "moderate"} risk`}
                    </span>
                  </div>
                </div>

                {prediction.is_valid_leaf === false ? (
                  <div className="mt-4 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                    <div>
                      <div className="font-bold">{t("notALeafTitle")}</div>
                      <p className="mt-1 text-xs leading-relaxed text-rose-800">
                        {trDynamic(
                          prediction.rejection_reason ??
                            "No maize leaf detected. Please point the camera directly at a single maize leaf."
                        )}
                      </p>
                    </div>
                  </div>
                ) : (
                  <>
                {/* 2x2 Bento Metric Tiles (inspired by Zolve Plant Health) */}
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-forest-100 text-forest-700">
                      <Leaf className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-slate-500">Condition</div>
                      <div className="truncate text-sm font-bold text-slate-900">
                        {prediction.is_uncertain
                          ? t("uncertainTitle")
                          : localizedAdvice?.display_name ?? prediction.label}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-forest-100 text-forest-700">
                      <Activity className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Confidence</div>
                      <div className="text-sm font-bold text-slate-900">{prediction.confidence_pct}%</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                      <ShieldAlert className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Severity</div>
                      <div className="text-sm font-bold capitalize text-slate-900">
                        {localizedAdvice?.severity ?? "moderate"}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-forest-100 text-forest-700">
                      <Cpu className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">Inference Engine</div>
                      <div className="text-sm font-bold text-slate-900">{prediction.model_mode}</div>
                    </div>
                  </div>
                </div>

                {prediction.is_uncertain && (
                  <div className="mt-3 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>{t("uncertainWarning")}</span>
                  </div>
                )}

                {/* 4-Class Confidence Breakdown */}
                {prediction.probabilities && Object.keys(prediction.probabilities).length > 0 && (
                  <div className="mt-4 space-y-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Class Probability Breakdown
                    </div>
                    {Object.entries(prediction.probabilities)
                      .sort((a, b) => b[1] - a[1])
                      .map(([cls, prob]) => {
                        const pct = Math.round(prob * 1000) / 10;
                        const isTop = cls === prediction.label;
                        return (
                          <div key={cls} className="space-y-1">
                            <div className="flex justify-between text-xs font-medium">
                              <span className={isTop ? "font-bold text-forest-700" : "text-slate-600"}>
                                {cls}
                              </span>
                              <span className="font-semibold text-slate-900">{pct}%</span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  isTop ? "bg-forest-600" : "bg-slate-400"
                                }`}
                                style={{ width: `${Math.max(2, pct)}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}

                {/* Symptoms & Treatment */}
                {localizedAdvice && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl bg-slate-50 p-3.5">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                        {t("symptoms")}
                      </h3>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-600">
                        {localizedAdvice.symptoms.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-2xl bg-forest-50 p-3.5">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-forest-700">
                        {t("treatment")}
                      </h3>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-700">
                        {localizedAdvice.treatment.map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {/* Plot & GPS Logging */}
                <div className="mt-4 space-y-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-semibold text-slate-600">Plot:</span>
                    {["North Plot", "South Plot", "Plot A", "Riverbed"].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPlotName(preset)}
                        className={`rounded-full px-2.5 py-0.5 font-semibold transition ${
                          plotName === preset
                            ? "bg-forest-600 text-white"
                            : "border border-slate-200 bg-white text-slate-600 hover:bg-forest-50"
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={plotName}
                      onChange={(e) => setPlotName(e.target.value)}
                      placeholder="Plot name"
                      className="sm:w-36 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-forest-600"
                    />
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder={t("fieldNotesPlaceholder")}
                      className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-forest-600"
                    />
                    <button
                      type="button"
                      onClick={() => void handleLogDetection()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full bg-forest-700 px-4 py-2 text-xs font-semibold text-white hover:bg-forest-800"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      {t("logGps")}
                    </button>
                  </div>
                  {gpsStatus && (
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-forest-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {gpsStatus}
                    </p>
                  )}
                </div>
                  </>
                )}
              </section>
            ) : (
              <section className="glass-card flex flex-col justify-center rounded-3xl p-6">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-forest-100 text-forest-700">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">{t("readyToDiagnose")}</h2>
                    <p className="text-xs text-slate-500">{t("readyHint")}</p>
                  </div>
                </div>
              </section>
            )}

            {/* Recent Updates / Scans Card (inspired by Zolve & Mobile Notes UI) */}
            <section className="glass-card rounded-3xl p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">{t("recentScans")}</h2>
                  <p className="text-xs text-slate-500">
                    {isOnline ? `${logs.length} synced` : t("offline")} · {offlineLogs.length} queued
                  </p>
                </div>
                <Link
                  href="/farmer/history"
                  className="text-xs font-semibold text-forest-700 hover:underline"
                >
                  {t("seeAll")}
                </Link>
              </div>

              <div className="mt-4 space-y-2.5">
                {combinedMapLogs.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-6 text-center text-xs text-slate-500">
                    {t("noLogs")}
                  </p>
                ) : (
                  combinedMapLogs.slice(0, 4).map((entry) => (
                    <div
                      key={entry.client_id ?? entry.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-2.5 transition hover:bg-white"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {entry.image_data_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={entry.image_data_url}
                            alt={entry.disease}
                            onClick={() =>
                              setLightbox({
                                src: entry.image_data_url!,
                                caption: `${entry.verified_label ?? entry.disease} (${entry.confidence_pct}%)`,
                              })
                            }
                            className="h-12 w-12 shrink-0 cursor-pointer rounded-xl object-cover"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-forest-100 text-forest-700">
                            <Leaf className="h-5 w-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-slate-900">
                            {entry.verified_label ?? entry.disease}
                          </div>
                          <div className="truncate text-[11px] text-slate-500">
                            {entry.plot_name ? `${entry.plot_name} · ` : ""}
                            {new Date(entry.timestamp).toLocaleString()}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            entry.id < 0 || entry.review_status === "pending_review"
                              ? "bg-amber-100 text-amber-800"
                              : entry.review_status === "retake_requested"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-forest-100 text-forest-700"
                          }`}
                        >
                          {entry.confidence_pct}%
                        </span>
                        {entry.id > 0 && (
                          <button
                            type="button"
                            onClick={() => setDeleteLogId(entry.id)}
                            aria-label="Delete scan log"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>

        {/* Bottom Full-Width Field Map */}
        <section className="glass-card rounded-3xl p-6">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">{t("mapTitle")}</h2>
              <p className="text-xs text-slate-500">Geotagged leaf detections across your plots</p>
            </div>
            <Link href="/farmer/map" className="text-xs font-semibold text-forest-700 hover:underline">
              Open Analytical Map →
            </Link>
          </div>
          <FieldMap logs={combinedMapLogs} />
        </section>
      </div>

      <ImageLightbox
        src={lightbox?.src ?? null}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />
      <ConfirmDialog
        open={deleteLogId !== null}
        title="Delete Scan?"
        message="Are you sure you want to remove this scan from your history and map?"
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteLogId(null)}
        onConfirm={() => {
          const id = deleteLogId;
          setDeleteLogId(null);
          if (id !== null) void handleDeleteLog(id);
        }}
      />
    </RoleGuard>
  );
}
