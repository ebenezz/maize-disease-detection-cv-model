"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, BookOpen, ClipboardList, Cpu, Download, MapPin, Save, Users } from "lucide-react";
import { AnalyticsCharts } from "@/components/AnalyticsCharts";
import { useAppContext } from "@/components/AppProvider";
import { ImageLightbox } from "@/components/ImageLightbox";
import { RoleGuard } from "@/components/RoleGuard";
import {
  downloadRetrainingZip,
  fetchAnalytics,
  fetchConfusionMatrixBlobUrl,
  fetchModelInfo,
  updateModelSettings,
} from "@/lib/api";
import type { AnalyticsSummary, ModelInfo } from "@/lib/types";

export default function AdminOverviewPage() {
  const { showToast } = useAppContext();
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [modelInfo, setModelInfo] = useState<ModelInfo | null>(null);
  const [thresholdPct, setThresholdPct] = useState(65);
  const [savingThreshold, setSavingThreshold] = useState(false);
  const [confusionMatrixUrl, setConfusionMatrixUrl] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ src: string; caption: string } | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const [summary, info] = await Promise.all([fetchAnalytics(), fetchModelInfo()]);
      setAnalytics(summary);
      setModelInfo(info);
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

  return (
    <RoleGuard allowedRoles={["super_admin"]}>
      <div className="space-y-6">
        {/* Outbreak Alert Banner */}
        {alerts.length > 0 && (
          <section className="rounded-2xl border border-rose-200 bg-rose-50 p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <h2 className="text-sm font-bold text-rose-800">Outbreak Threshold Alert</h2>
                <p className="mt-0.5 text-xs text-rose-700">
                  Elevated disease prevalence detected across recent field scans (≥ 35% of total):
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {alerts.map((alert) => (
                    <span
                      key={alert.disease}
                      className="rounded-full bg-rose-600 px-3 py-0.5 text-xs font-semibold text-white"
                    >
                      {alert.disease}: {alert.count} scans ({alert.percentage}%)
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* KPI Cards */}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: "Total Scans", value: analytics?.total_scans ?? 0 },
            {
              label: "Healthy vs Diseased",
              value: `${analytics?.healthy_count ?? 0} / ${analytics?.diseased_count ?? 0}`,
            },
            { label: "Uncertain (< threshold)", value: analytics?.uncertain_count ?? 0 },
            { label: "Pending Review", value: analytics?.pending_review_count ?? 0 },
            { label: "Top Disease", value: analytics?.most_common_disease ?? "—" },
          ].map((card) => (
            <div key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{card.label}</div>
              <div className="mt-1 text-xl font-bold text-forest-700">{card.value}</div>
            </div>
          ))}
        </section>

        {/* Visual Charts */}
        <AnalyticsCharts analytics={analytics} />

        {/* Model Status, Threshold Control, Retraining Export & Quick Links */}
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="h-5 w-5 text-forest-600" />
                <h2 className="text-base font-bold text-slate-900">Active AI Model &amp; Controls</h2>
              </div>
              <button
                type="button"
                onClick={() => void handleRetrainingExport()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-forest-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-700"
              >
                <Download className="h-3.5 w-3.5" />
                Retraining ZIP
              </button>
            </div>

            {modelInfo && (
              <>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <dt className="text-slate-500">Model</dt>
                  <dd className="font-semibold">{modelInfo.model_name}</dd>
                  <dt className="text-slate-500">Active Mode</dt>
                  <dd className="font-semibold">{modelInfo.model_mode}</dd>
                  <dt className="text-slate-500">Version</dt>
                  <dd className="font-semibold">{modelInfo.version}</dd>
                  <dt className="text-slate-500">TFLite Export Ready</dt>
                  <dd className="font-semibold">{modelInfo.tflite_exists ? "Yes" : "Not trained yet"}</dd>
                  <dt className="text-slate-500">Classes</dt>
                  <dd className="font-semibold">{modelInfo.classes.join(", ")}</dd>
                </dl>

                {/* Dynamic Confidence Threshold Control */}
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Low-Confidence Guardrail Threshold</span>
                    <span className="rounded bg-forest-100 px-2 py-0.5 text-forest-700">{thresholdPct}%</span>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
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
                      className="inline-flex items-center gap-1 rounded-lg bg-forest-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-700 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Scans below {thresholdPct}% are flagged as uncertain and routed to the Agronomist queue.
                  </p>
                </div>

                {confusionMatrixUrl && (
                  <div className="mt-4">
                    <div className="mb-1 text-xs font-semibold text-slate-600">Validation Confusion Matrix</div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={confusionMatrixUrl}
                      alt="Validation confusion matrix"
                      onClick={() =>
                        setLightbox({ src: confusionMatrixUrl, caption: "Validation Confusion Matrix" })
                      }
                      className="max-h-52 w-full cursor-pointer rounded-xl border border-slate-200 bg-white object-contain p-1"
                    />
                  </div>
                )}
              </>
            )}
          </section>

          <section className="space-y-3">
            {[
              {
                href: "/admin/logs",
                title: "Field Logs & Map",
                desc: "Filter regional detections, inspect leaf photos, export CSV/JSON, or print reports.",
                icon: MapPin,
              },
              {
                href: "/admin/users",
                title: "User Management",
                desc: "Search accounts, change roles, reset passwords, or disable access.",
                icon: Users,
              },
              {
                href: "/admin/advice",
                title: "Treatment Advice Manager",
                desc: "Update disease summaries, symptoms, and recommended field treatments.",
                icon: BookOpen,
              },
              {
                href: "/admin/audit",
                title: "System Audit Log",
                desc: "Review security and administrative activity across the platform.",
                icon: ClipboardList,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-forest-500 hover:shadow-md"
                >
                  <div className="flex items-start gap-3">
                    <div className="rounded-xl bg-forest-50 p-2.5 text-forest-700">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                      <p className="mt-0.5 text-xs text-slate-500">{item.desc}</p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                </Link>
              );
            })}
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
