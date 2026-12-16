"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Camera, MapPin } from "lucide-react";
import { AnalyticsCharts } from "@/components/AnalyticsCharts";
import { useAppContext } from "@/components/AppProvider";
import { FieldMap } from "@/components/FieldMap";
import { RoleGuard } from "@/components/RoleGuard";
import { fetchLogs } from "@/lib/api";
import type { AnalyticsSummary, ScanLog } from "@/lib/types";

export default function FarmerAnalyticalMapPage() {
  const { showToast } = useAppContext();
  const [logs, setLogs] = useState<ScanLog[]>([]);
  const [plotFilter, setPlotFilter] = useState("all");
  const [diseaseFilter, setDiseaseFilter] = useState("all");

  const loadLogs = useCallback(async () => {
    try {
      const rows = await fetchLogs({ mine: true, plot_name: plotFilter, disease: diseaseFilter });
      setLogs(rows);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load map data", "error");
    }
  }, [plotFilter, diseaseFilter, showToast]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const byDisease: Record<string, number> = {};
  const byDayMap: Record<string, { total: number; diseased: number }> = {};
  let healthyCount = 0;

  for (const row of logs) {
    const label = row.verified_label ?? row.disease;
    byDisease[label] = (byDisease[label] ?? 0) + 1;
    if (label === "Healthy") healthyCount += 1;
    const day = (row.timestamp || "").slice(0, 10);
    if (day) {
      if (!byDayMap[day]) byDayMap[day] = { total: 0, diseased: 0 };
      byDayMap[day].total += 1;
      if (label !== "Healthy") byDayMap[day].diseased += 1;
    }
  }

  const miniAnalytics: AnalyticsSummary = {
    total_scans: logs.length,
    healthy_count: healthyCount,
    diseased_count: logs.length - healthyCount,
    uncertain_count: logs.filter((l) => l.is_uncertain).length,
    pending_review_count: logs.filter((l) => l.review_status === "pending_review").length,
    most_common_disease: Object.entries(byDisease).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    by_disease: byDisease,
    by_day: Object.keys(byDayMap)
      .sort()
      .slice(-14)
      .map((date) => ({ date, ...byDayMap[date] })),
  };

  const knownPlots = Array.from(new Set(logs.map((l) => l.plot_name).filter(Boolean))) as string[];
  const healthPct = logs.length ? Math.round((healthyCount / logs.length) * 100) : 100;

  return (
    <RoleGuard allowedRoles={["farmer", "agronomist", "super_admin"]}>
      <div className="space-y-5">
        <section className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Farm Health</div>
            <div className="mt-1 text-2xl font-bold text-forest-700">{healthPct}% Healthy</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Mapped Scans</div>
            <div className="mt-1 text-2xl font-bold text-forest-700">{logs.length}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Top Condition</div>
            <div className="mt-1 text-2xl font-bold text-forest-700">{miniAnalytics.most_common_disease ?? "—"}</div>
          </div>
        </section>

        <AnalyticsCharts analytics={miniAnalytics} />

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-forest-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">Analytical Field Map</h2>
                <p className="text-xs text-slate-500">Inspect GPS clusters across your maize plots.</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter by plot"
                value={plotFilter}
                onChange={(e) => setPlotFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="all">All Plots</option>
                {knownPlots.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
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
              <Link
                href="/farmer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-forest-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-700"
              >
                <Camera className="h-3.5 w-3.5" />
                New Scan
              </Link>
            </div>
          </div>

          <div className="mt-4">
            <FieldMap logs={logs} />
          </div>
        </section>
      </div>
    </RoleGuard>
  );
}
