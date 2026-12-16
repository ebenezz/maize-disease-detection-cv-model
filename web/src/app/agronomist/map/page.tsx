"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Download, MapPin, Search } from "lucide-react";
import { AnalyticsCharts } from "@/components/AnalyticsCharts";
import { useAppContext } from "@/components/AppProvider";
import { FieldMap } from "@/components/FieldMap";
import { RoleGuard } from "@/components/RoleGuard";
import { downloadExportFile, fetchAnalytics, fetchLogs } from "@/lib/api";
import type { AnalyticsSummary, ScanLog } from "@/lib/types";

export default function AgronomistRegionalMapPage() {
  const { showToast } = useAppContext();
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [logs, setLogs] = useState<ScanLog[]>([]);
  const [diseaseFilter, setDiseaseFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [summary, rows] = await Promise.all([
        fetchAnalytics(),
        fetchLogs({
          disease: diseaseFilter,
          review_status: statusFilter,
          search: searchQuery,
        }),
      ]);
      setAnalytics(summary);
      setLogs(rows);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load regional insights", "error");
    }
  }, [diseaseFilter, statusFilter, searchQuery, showToast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const misclassifications = analytics?.misclassifications ?? [];

  return (
    <RoleGuard allowedRoles={["agronomist", "super_admin"]}>
      <div className="space-y-5">
        {/* KPI Cards */}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Pending Queue", value: analytics?.pending_review_count ?? 0 },
            { label: "Verified by Expert", value: analytics?.verified_count ?? 0 },
            { label: "Overridden by Expert", value: analytics?.overridden_count ?? 0 },
            { label: "AI Agreement Rate", value: `${analytics?.ai_agreement_pct ?? 100}%` },
          ].map((card) => (
            <div key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{card.label}</div>
              <div className="mt-1 text-2xl font-bold text-forest-700">{card.value}</div>
            </div>
          ))}
        </section>

        {/* Charts */}
        <AnalyticsCharts analytics={analytics} />

        {/* AI Misclassification Insights */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">AI Misclassification Insights</h2>
              <p className="text-xs text-slate-500">
                Most frequent overrides where the Agronomist corrected the model&apos;s prediction.
              </p>
            </div>
          </div>

          {misclassifications.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              No AI misclassifications recorded yet — all reviewed scans matched the model prediction.
            </p>
          ) : (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {misclassifications.map((item) => (
                <div
                  key={`${item.predicted}-${item.actual}`}
                  className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-700">{item.predicted}</span>
                    <span className="mx-1.5 text-slate-400">→</span>
                    <span className="font-bold text-forest-700">{item.actual}</span>
                  </div>
                  <span className="rounded-full bg-amber-600 px-2 py-0.5 font-bold text-white">
                    {item.count}×
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Regional Map & Export */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-forest-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">Regional Field Map ({logs.length} scans)</h2>
                <p className="text-xs text-slate-500">Monitor disease clusters across all farms.</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void downloadExportFile("csv", diseaseFilter)}
                className="inline-flex items-center gap-1 rounded-xl bg-forest-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-700"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => void downloadExportFile("json", diseaseFilter)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search farmer, plot, or notes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-sm outline-none focus:border-forest-600"
              />
            </div>

            <select
              aria-label="Filter by disease"
              value={diseaseFilter}
              onChange={(e) => setDiseaseFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="all">All Diseases</option>
              <option value="Healthy">Healthy</option>
              <option value="Common Rust">Common Rust</option>
              <option value="Gray Leaf Spot">Gray Leaf Spot</option>
              <option value="Northern Leaf Blight">Northern Leaf Blight</option>
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="all">All Statuses</option>
              <option value="pending_review">Pending Review</option>
              <option value="verified">Verified</option>
              <option value="overridden">Overridden</option>
              <option value="auto_accepted">Auto Accepted</option>
            </select>
          </div>

          <div className="mt-4">
            <FieldMap logs={logs} />
          </div>
        </section>
      </div>
    </RoleGuard>
  );
}
