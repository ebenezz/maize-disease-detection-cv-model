"use client";

import type { AnalyticsSummary } from "@/lib/types";

const DISEASE_COLORS: Record<string, string> = {
  Healthy: "#2d6a4f",
  "Common Rust": "#d97706",
  "Gray Leaf Spot": "#40916c",
  "Northern Leaf Blight": "#dc2626",
};

export function AnalyticsCharts({ analytics }: { analytics: AnalyticsSummary | null }) {
  if (!analytics) return null;

  const entries = Object.entries(analytics.by_disease).sort((a, b) => b[1] - a[1]);
  const total = analytics.total_scans || 1;
  const days = analytics.by_day ?? [];
  const maxDayTotal = Math.max(1, ...days.map((d) => d.total));

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* Disease Distribution */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Disease Distribution</h3>
            <p className="text-xs text-slate-500">Breakdown across {analytics.total_scans} total scans</p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
            {analytics.total_scans} scans
          </span>
        </div>

        {entries.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">No scan data recorded yet.</p>
        ) : (
          <div className="space-y-3">
            {entries.map(([label, count]) => {
              const pct = Math.round((count / total) * 100);
              const color = DISEASE_COLORS[label] ?? "#2d6a4f";
              return (
                <div key={label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="flex items-center gap-2 text-slate-700">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                      {label}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${Math.max(4, pct)}%`, backgroundColor: color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Scans Over Time */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Recent Scan Activity</h3>
            <p className="text-xs text-slate-500">Daily total vs. diseased detections (last 14 active days)</p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-forest-600" /> Total
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-amber-600" /> Diseased
            </span>
          </div>
        </div>

        {days.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">No daily activity yet.</p>
        ) : (
          <div className="flex h-40 items-end gap-2 pt-2">
            {days.map((day) => {
              const totalHeight = Math.max(8, Math.round((day.total / maxDayTotal) * 100));
              const diseasedHeight = day.diseased
                ? Math.max(6, Math.round((day.diseased / maxDayTotal) * 100))
                : 0;
              return (
                <div key={day.date} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[10px] font-semibold text-slate-600">{day.total}</span>
                  <div className="relative flex h-28 w-full max-w-[28px] items-end overflow-hidden rounded-t-md bg-slate-100">
                    <div
                      className="w-full rounded-t-md bg-forest-600/80 transition-all"
                      style={{ height: `${totalHeight}%` }}
                      title={`${day.date}: ${day.total} total, ${day.diseased} diseased`}
                    />
                    {diseasedHeight > 0 && (
                      <div
                        className="absolute bottom-0 left-0 right-0 rounded-t-md bg-amber-600/90"
                        style={{ height: `${diseasedHeight}%` }}
                      />
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500">{day.date.slice(5)}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
