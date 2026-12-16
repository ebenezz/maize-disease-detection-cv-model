"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Cpu, MapPin, Users } from "lucide-react";
import { AnalyticsCharts } from "@/components/AnalyticsCharts";
import { useAppContext } from "@/components/AppProvider";
import { ImageLightbox } from "@/components/ImageLightbox";
import { RoleGuard } from "@/components/RoleGuard";
import { fetchAnalytics, fetchConfusionMatrixBlobUrl, fetchModelInfo } from "@/lib/api";
import type { AnalyticsSummary, ModelInfo } from "@/lib/types";

export default function AdminOverviewPage() {
  const { showToast } = useAppContext();
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [modelInfo, setModelInfo] = useState<ModelInfo | null>(null);
  const [confusionMatrixUrl, setConfusionMatrixUrl] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ src: string; caption: string } | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const [summary, info] = await Promise.all([fetchAnalytics(), fetchModelInfo()]);
      setAnalytics(summary);
      setModelInfo(info);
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

  return (
    <RoleGuard allowedRoles={["super_admin"]}>
      <div className="space-y-6">
        {/* KPI Cards */}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: "Total Scans", value: analytics?.total_scans ?? 0 },
            {
              label: "Healthy vs Diseased",
              value: `${analytics?.healthy_count ?? 0} / ${analytics?.diseased_count ?? 0}`,
            },
            { label: "Uncertain (< 65%)", value: analytics?.uncertain_count ?? 0 },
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

        {/* Model Status & Quick Navigation */}
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <Cpu className="h-5 w-5 text-forest-600" />
              <h2 className="text-base font-bold text-slate-900">Active AI Model Status</h2>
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
                  <dt className="text-slate-500">Confidence Threshold</dt>
                  <dd className="font-semibold">{Math.round(modelInfo.confidence_threshold * 100)}%</dd>
                  <dt className="text-slate-500">TFLite Export Ready</dt>
                  <dd className="font-semibold">{modelInfo.tflite_exists ? "Yes" : "Not trained yet"}</dd>
                  <dt className="text-slate-500">Classes</dt>
                  <dd className="font-semibold">{modelInfo.classes.join(", ")}</dd>
                </dl>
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
                      className="max-h-56 w-full cursor-pointer rounded-xl border border-slate-200 bg-white object-contain p-1"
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
                desc: "Create Farmer or Agronomist accounts, change roles, or disable access.",
                icon: Users,
              },
              {
                href: "/admin/advice",
                title: "Treatment Advice Manager",
                desc: "Update disease summaries, symptoms, and recommended field treatments.",
                icon: BookOpen,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-forest-500 hover:shadow-md"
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
