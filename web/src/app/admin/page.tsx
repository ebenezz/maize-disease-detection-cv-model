"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  Eye,
  MessageSquarePlus,
  Save,
  ScanLine,
} from "lucide-react";
import { AnalyticsCharts } from "@/components/AnalyticsCharts";
import { useAppContext } from "@/components/AppProvider";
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
      setSupportItems(support.slice(0, 4));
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
  const healthyPct = total ? Math.round(((analytics?.healthy_count ?? 0) / total) * 100) : 0;

  return (
    <RoleGuard allowedRoles={["super_admin"]}>
      <div className="space-y-6">
        {/* Outbreak Alert Banner */}
        {alerts.length > 0 && (
          <section className="rounded-2xl border border-rose-200 bg-rose-50 p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div className="flex flex-1 flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-rose-800">Outbreak Threshold Alert</h2>
                  <p className="text-xs text-rose-700">
                    Elevated disease prevalence detected across field scans (≥ 35% of total).
                  </p>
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
            </div>
          </section>
        )}

        {/* Clean 4-Card KPI Row */}
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Scans</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">{total}</div>
              <div className="mt-1 text-xs text-slate-500">
                {analytics?.healthy_count ?? 0} healthy · {analytics?.diseased_count ?? 0} diseased
              </div>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-forest-100 text-forest-700">
              <ScanLine className="h-5 w-5" />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Healthy Rate</div>
              <div className="mt-1 text-2xl font-bold text-forest-700">{healthyPct}%</div>
              <div className="mt-1 text-xs text-slate-500">Across all logged plots</div>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-forest-100 text-forest-700">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pending Review</div>
              <div className="mt-1 text-2xl font-bold text-amber-600">{analytics?.pending_review_count ?? 0}</div>
              <div className="mt-1 text-xs text-slate-500">
                {analytics?.uncertain_count ?? 0} below {thresholdPct}% confidence
              </div>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <Clock className="h-5 w-5" />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Top Condition</div>
              <div className="mt-1 text-xl font-bold text-slate-900">
                {analytics?.most_common_disease ?? "—"}
              </div>
              <div className="mt-1 text-xs text-slate-500">Most frequent detection</div>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
              <Activity className="h-5 w-5" />
            </div>
          </div>
        </section>

        {/* Visual Charts */}
        <AnalyticsCharts analytics={analytics} />

        {/* Bottom Row: Model Controls & Support Inbox */}
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Active AI Model & Controls */}
          <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest-100 text-forest-700">
                    <Cpu className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">AI Model &amp; Guardrail</h2>
                    <p className="text-xs text-slate-500">
                      {modelInfo?.model_name ?? "Maize MobileNetV2"} ·{" "}
                      <span className="font-semibold text-forest-700">
                        {modelInfo?.model_mode === "tflite" ? "TFLite Live" : "Demo Fallback"}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {confusionMatrixUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setLightbox({ src: confusionMatrixUrl, caption: "Validation Confusion Matrix" })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Confusion Matrix
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleRetrainingExport()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-forest-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Retraining ZIP
                  </button>
                </div>
              </div>

              <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Confidence Threshold</span>
                  <span className="rounded-full bg-forest-100 px-2.5 py-0.5 text-forest-700">{thresholdPct}%</span>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <input
                    type="range"
                    min={30}
                    max={95}
                    step={1}
                    aria-label="Confidence threshold percentage"
                    value={thresholdPct}
                    onChange={(e) => setThresholdPct(Number(e.target.value))}
                    className="flex-1 accent-forest-600"
                  />
                  <button
                    type="button"
                    disabled={savingThreshold}
                    onClick={() => void handleSaveThreshold()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-forest-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-forest-700 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save
                  </button>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Scans below {thresholdPct}% are routed to the Agronomist review queue.
                </p>
              </div>
            </div>

            {modelInfo && (
              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-100 pt-4">
                {modelInfo.classes.map((cls) => (
                  <span
                    key={cls}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700"
                  >
                    {cls}
                  </span>
                ))}
              </div>
            )}

            {confusionMatrixUrl && (
              <div className="mt-4 border-t border-slate-100 pt-4">
                <div className="mb-1.5 text-xs font-semibold text-slate-600">Validation Confusion Matrix</div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={confusionMatrixUrl}
                  alt="Validation confusion matrix"
                  onClick={() =>
                    setLightbox({ src: confusionMatrixUrl, caption: "Validation Confusion Matrix" })
                  }
                  className="max-h-56 w-full cursor-pointer rounded-xl border border-slate-200 bg-white object-contain p-1 transition hover:opacity-95"
                />
              </div>
            )}
          </section>

          {/* Recent Support & Feedback Inbox */}
          <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                    <MessageSquarePlus className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">User Reports &amp; Feedback</h2>
                    <p className="text-xs text-slate-500">Latest submissions from Farmers &amp; Agronomists</p>
                  </div>
                </div>
                <Link
                  href="/admin/support"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-forest-700 hover:underline"
                >
                  View all <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="mt-4 space-y-2.5">
                {supportItems.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                    No issues or feedback submitted yet.
                  </div>
                ) : (
                  supportItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              item.kind === "issue"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {item.kind}
                          </span>
                          <span className="truncate text-xs font-bold text-slate-900">{item.subject}</span>
                        </div>
                        <p className="mt-1 truncate text-xs text-slate-600">{item.message}</p>
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-400">{item.user_name}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>
      </div>

      <ImageLightbox
        src={lightbox?.src ?? null}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />
    </RoleGuard>
  );
}
