"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Leaf,
  MessageSquarePlus,
  Save,
  ScanLine,
} from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CustomSlider } from "@/components/CustomSlider";
import { ImageLightbox } from "@/components/ImageLightbox";
import { RoleGuard } from "@/components/RoleGuard";
import {
  downloadRetrainingZip,
  fetchAdminSupport,
  fetchAnalytics,
  fetchConfusionMatrixBlobUrl,
  fetchModelInfo,
  updateModelSettings,
} from "@/lib/api";
import type { AnalyticsSummary, ModelInfo, SupportMessage } from "@/lib/types";

export default function AdminOverviewPage() {
  const { showToast } = useAppContext();
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [modelInfo, setModelInfo] = useState<ModelInfo | null>(null);
  const [supportItems, setSupportItems] = useState<SupportMessage[]>([]);
  const [thresholdPct, setThresholdPct] = useState(65);
  const [savingThreshold, setSavingThreshold] = useState(false);
  const [confusionMatrixUrl, setConfusionMatrixUrl] = useState<string | null>(null);
  const [confirmRetrainOpen, setConfirmRetrainOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; caption: string } | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const [summary, info, support] = await Promise.all([
        fetchAnalytics(),
        fetchModelInfo(),
        fetchAdminSupport().catch(() => []),
      ]);
      setAnalytics(summary);
      setModelInfo(info);
      setSupportItems(support.slice(0, 3));
      setThresholdPct(Math.round(info.confidence_threshold * 100));
      if (info.confusion_matrix_exists) {
        const cmUrl = await fetchConfusionMatrixBlobUrl().catch(() => null);
        if (cmUrl) setConfusionMatrixUrl(cmUrl);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load overview", "error");
    }
  }, [showToast]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSaveThreshold = async () => {
    setSavingThreshold(true);
    try {
      const updated = await updateModelSettings(thresholdPct / 100);
      setModelInfo(updated);
      showToast(`Confidence threshold updated to ${thresholdPct}%.`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to update threshold", "error");
    } finally {
      setSavingThreshold(false);
    }
  };

  const handleRetrainingExport = async () => {
    try {
      await downloadRetrainingZip();
      showToast("Downloaded verified retraining dataset ZIP.", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Retraining export failed", "error");
    }
  };

  const alerts = analytics?.outbreak_alerts ?? [];
  const total = analytics?.total_scans ?? 0;
  const healthyCount = analytics?.healthy_count ?? 0;
  const diseasedCount = analytics?.diseased_count ?? 0;
  const healthyPct = total ? Math.round((healthyCount / total) * 100) : 100;
  const days = analytics?.by_day ?? [];
  const maxDayTotal = Math.max(1, ...days.map((d) => d.total));
  const peakDay = days.reduce<{ date: string; total: number } | null>(
    (best, d) => (!best || d.total > best.total ? { date: d.date, total: d.total } : best),
    null
  );
  const diseaseEntries = Object.entries(analytics?.by_disease ?? {}).sort((a, b) => b[1] - a[1]);

  return (
    <RoleGuard allowedRoles={["super_admin"]}>
      <div className="space-y-7">
        {/* 1. Top Hero Banner (Inspired by Intelligent Eco System reference) */}
        <section className="relative overflow-hidden rounded-3xl border border-white/80 bg-gradient-to-br from-[#dce6d8] via-[#edf3ea] to-[#cddcc8] p-7 shadow-sm sm:p-9">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-xl space-y-4">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest-700">
                  <Leaf className="h-3.5 w-3.5" />
                  Dashboard Overview
                </span>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                  MAIZE INTELLIGENCE ECOSYSTEM
                </h2>
                <p className="mt-1 text-xs text-slate-600 sm:text-sm">
                  Real-time crop disease surveillance, agronomist verification &amp; field analytics.
                </p>
              </div>

              {/* Two Floating Glass Hero Mini-Cards */}
              <div className="grid gap-3 sm:grid-cols-2">
                <Link
                  href="/admin/logs"
                  className="group rounded-2xl border border-white/80 bg-white/75 p-4 backdrop-blur-md transition hover:bg-white"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                    <span>Total Field Scans</span>
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-xs transition group-hover:bg-forest-600 group-hover:text-white">
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <div className="mt-2 text-2xl font-bold text-slate-900">{total}</div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                    <div
                      className="h-full rounded-full bg-forest-600"
                      style={{ width: `${Math.min(100, Math.max(12, total * 8))}%` }}
                    />
                  </div>
                </Link>

                <Link
                  href="/admin/logs"
                  className="group rounded-2xl border border-white/80 bg-white/75 p-4 backdrop-blur-md transition hover:bg-white"
                >
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                    <span>Healthy Crop Rate</span>
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white shadow-xs transition group-hover:bg-forest-600 group-hover:text-white">
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <div className="mt-2 text-2xl font-bold text-forest-700">{healthyPct}%</div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-amber-100">
                    <div className="h-full rounded-full bg-forest-600" style={{ width: `${healthyPct}%` }} />
                  </div>
                </Link>
              </div>
            </div>

            {/* Right Floating System Metrics */}
            <div className="flex flex-wrap items-center gap-6 rounded-2xl border border-white/80 bg-white/70 px-5 py-4 backdrop-blur-md">
              <div>
                <div className="text-xl font-bold text-slate-900">{thresholdPct}%</div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Guardrail Threshold
                </div>
              </div>
              <div className="h-8 w-px bg-slate-300/70" />
              <div>
                <div className="text-xl font-bold text-forest-700">
                  {modelInfo?.model_mode === "tflite" ? "TFLite" : "Demo"}
                </div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Model Status
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Outbreak Alert Banner (when triggered) */}
        {alerts.length > 0 && (
          <section className="rounded-2xl border border-rose-200 bg-rose-50 p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-5 w-5 text-rose-600" />
                <div>
                  <h3 className="text-sm font-bold text-rose-800">Outbreak Threshold Alert</h3>
                  <p className="text-xs text-rose-700">Elevated disease prevalence (≥ 35% of scans).</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {alerts.map((alert) => (
                  <span
                    key={alert.disease}
                    className="rounded-full bg-rose-600 px-3 py-1 text-xs font-semibold text-white"
                  >
                    {alert.disease}: {alert.count} ({alert.percentage}%)
                  </span>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 2. Middle Row: 3 Compact KPIs + Model Control + Support/Outbreak */}
        <section className="grid gap-5 lg:grid-cols-12">
          {/* 3 Compact KPI Cards */}
          <div className="grid gap-5 sm:grid-cols-3 lg:col-span-6">
            <div className="glass-card flex flex-col justify-between rounded-3xl p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                  <Activity className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                  Detected
                </span>
              </div>
              <div className="mt-4">
                <div className="text-2xl font-bold text-slate-900">{diseasedCount}</div>
                <div className="text-xs text-slate-500">Diseased Scans</div>
              </div>
            </div>

            <div className="glass-card flex flex-col justify-between rounded-3xl p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-rose-100 text-rose-700">
                  <Clock className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-bold text-rose-700">
                  Queue
                </span>
              </div>
              <div className="mt-4">
                <div className="text-2xl font-bold text-slate-900">
                  {analytics?.pending_review_count ?? 0}
                </div>
                <div className="text-xs text-slate-500">Pending Review</div>
              </div>
            </div>

            <div className="glass-card flex flex-col justify-between rounded-3xl p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-forest-100 text-forest-700">
                  <ScanLine className="h-5 w-5" />
                </div>
                <span className="rounded-full bg-forest-100 px-2.5 py-0.5 text-[10px] font-bold text-forest-700">
                  Top
                </span>
              </div>
              <div className="mt-4">
                <div className="truncate text-base font-bold text-slate-900">
                  {analytics?.most_common_disease ?? "—"}
                </div>
                <div className="text-xs text-slate-500">Top Condition</div>
              </div>
            </div>
          </div>

          {/* Model Health & Guardrail Card */}
          <div className="glass-card rounded-3xl p-5 sm:p-6 lg:col-span-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900">Model Health</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-forest-100 px-2.5 py-0.5 text-[11px] font-bold text-forest-700">
                <CheckCircle2 className="h-3 w-3" /> Active
              </span>
            </div>
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Threshold</span>
                <span className="font-bold text-forest-700">{thresholdPct}%</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CustomSlider
                  ariaLabel="Confidence threshold percentage"
                  min={30}
                  max={95}
                  step={1}
                  value={thresholdPct}
                  onChange={setThresholdPct}
                />
                <button
                  type="button"
                  disabled={savingThreshold}
                  onClick={() => void handleSaveThreshold()}
                  className="rounded-xl bg-forest-600 p-2 text-white hover:bg-forest-700 disabled:opacity-50"
                  title="Save threshold"
                >
                  <Save className="h-4 w-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setConfirmRetrainOpen(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Retraining ZIP
              </button>
            </div>
          </div>

          {/* Dark Forest Card: Support & Matrix */}
          <div className="flex flex-col justify-between rounded-3xl bg-forest-800 p-5 sm:p-6 text-white shadow-sm lg:col-span-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">Support &amp; Matrix</span>
              <Link
                href="/admin/support"
                className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold hover:bg-white/25"
              >
                Inbox ({supportItems.length})
              </Link>
            </div>
            <div className="my-2 text-xs text-forest-100/85">
              {supportItems[0] ? (
                <div className="truncate">
                  <MessageSquarePlus className="mr-1 inline h-3.5 w-3.5 text-amber-400" />
                  {supportItems[0].subject}
                </div>
              ) : (
                "No open user reports"
              )}
            </div>
            {confusionMatrixUrl ? (
              <button
                type="button"
                onClick={() =>
                  setLightbox({ src: confusionMatrixUrl, caption: "Validation Confusion Matrix" })
                }
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/15 py-1.5 text-xs font-semibold text-white hover:bg-white/25"
              >
                <Cpu className="h-3.5 w-3.5" />
                View Confusion Matrix
              </button>
            ) : (
              <span className="text-[11px] text-forest-100/60">No matrix generated</span>
            )}
          </div>
        </section>

        {/* 3. Bottom Row: Lollipop Scan Activity + Segmented Disease Breakdown */}
        <section className="grid gap-6 lg:grid-cols-2">
          {/* Lollipop / Stem Scan Activity Chart */}
          <div className="glass-card rounded-3xl p-6 sm:p-7">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Scan Activity</h3>
                <p className="text-xs text-slate-500">Daily maize leaf screenings across all farms</p>
              </div>
              {peakDay && (
                <span className="rounded-full bg-forest-900 px-3 py-1 text-xs font-bold text-white">
                  Peak: {peakDay.total}
                </span>
              )}
            </div>

            {days.length === 0 ? (
              <p className="py-16 text-center text-xs text-slate-400">No scan activity recorded yet.</p>
            ) : (
              <div className="mt-6 flex h-44 items-end gap-3 px-2">
                {days.map((day) => {
                  const pct = Math.max(12, Math.round((day.total / maxDayTotal) * 100));
                  const isPeak = peakDay?.date === day.date;
                  return (
                    <div key={day.date} className="flex flex-1 flex-col items-center gap-2">
                      <div className="relative flex h-32 w-full items-end justify-center">
                        <div
                          className={`w-1 rounded-full ${
                            isPeak ? "bg-forest-600" : "bg-slate-300"
                          }`}
                          style={{ height: `${pct}%` }}
                        >
                          <div
                            className={`-ml-1 -mt-1.5 h-3 w-3 rounded-full border-2 border-white shadow-sm ${
                              isPeak ? "bg-forest-600" : day.diseased > 0 ? "bg-amber-600" : "bg-forest-500"
                            }`}
                            title={`${day.date}: ${day.total} scans (${day.diseased} diseased)`}
                          />
                        </div>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          isPeak ? "bg-forest-600 text-white" : "text-slate-500"
                        }`}
                      >
                        {day.date.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Segmented Disease Distribution & Validation Matrix Preview */}
          <div className="glass-card rounded-3xl p-6 sm:p-7">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Disease Distribution</h3>
                <p className="text-xs text-slate-500">Breakdown by detected maize condition</p>
              </div>
              <Link
                href="/admin/logs"
                className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                All Logs →
              </Link>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="space-y-3">
                {diseaseEntries.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">No scans recorded yet.</p>
                ) : (
                  diseaseEntries.map(([label, count]) => {
                    const pct = total ? Math.round((count / total) * 100) : 0;
                    const barColor =
                      label === "Healthy"
                        ? "bg-forest-600"
                        : label === "Northern Leaf Blight"
                          ? "bg-rose-600"
                          : "bg-amber-600";
                    return (
                      <div key={label} className="space-y-1">
                        <div className="flex justify-between text-xs font-semibold">
                          <span className="text-slate-700">{label}</span>
                          <span className="text-slate-900">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.max(4, pct)}%` }} />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {confusionMatrixUrl && (
                <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white/80 p-3">
                  <div className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Validation Matrix
                  </div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={confusionMatrixUrl}
                    alt="Validation confusion matrix"
                    onClick={() =>
                      setLightbox({ src: confusionMatrixUrl, caption: "Validation Confusion Matrix" })
                    }
                    className="max-h-36 w-full cursor-pointer rounded-xl object-contain transition hover:opacity-90"
                  />
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      <ImageLightbox
        src={lightbox?.src ?? null}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />
      <ConfirmDialog
        open={confirmRetrainOpen}
        title="Export Verified Retraining Dataset?"
        message="This will package all Agronomist-verified and overridden leaf images with manifest.json into a downloadable ZIP archive."
        confirmLabel="Download ZIP"
        onCancel={() => setConfirmRetrainOpen(false)}
        onConfirm={() => {
          setConfirmRetrainOpen(false);
          void handleRetrainingExport();
        }}
      />
    </RoleGuard>
  );
}
