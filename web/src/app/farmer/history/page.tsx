"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Camera, Download, History, Printer, Search, Trash2 } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { FieldMap } from "@/components/FieldMap";
import { ImageLightbox } from "@/components/ImageLightbox";
import { RoleGuard } from "@/components/RoleGuard";
import { deleteScanLog, fetchLogs } from "@/lib/api";
import { listOfflineLogs } from "@/lib/offlineQueue";
import type { OfflinePendingLog, ScanLog } from "@/lib/types";

function downloadFarmerCsv(rows: ScanLog[]): void {
  const headers = ["id", "plot_name", "disease", "verified_label", "confidence_pct", "review_status", "lat", "lng", "notes", "review_notes", "timestamp"];
  const escape = (val: unknown) => `"${String(val ?? "").replace(/"/g, '""')}"`;
  const lines = [
    headers.join(","),
    ...rows.map((r) =>
      [
        r.id,
        r.plot_name ?? "",
        r.disease,
        r.verified_label ?? "",
        r.confidence_pct,
        r.review_status,
        r.lat,
        r.lng,
        r.notes,
        r.review_notes,
        r.timestamp,
      ]
        .map(escape)
        .join(",")
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "my_maize_farm_report.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function FarmerHistoryPage() {
  const { user, isOnline, showToast } = useAppContext();
  const [logs, setLogs] = useState<ScanLog[]>([]);
  const [offlineLogs, setOfflineLogs] = useState<OfflinePendingLog[]>([]);
  const [diseaseFilter, setDiseaseFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [plotFilter, setPlotFilter] = useState("all");
  const [expertOnly, setExpertOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [lightbox, setLightbox] = useState<{ src: string; caption: string } | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const pending = await listOfflineLogs().catch(() => []);
      setOfflineLogs(pending);
      if (navigator.onLine) {
        const serverLogs = await fetchLogs({
          mine: true,
          disease: diseaseFilter,
          review_status: statusFilter,
          plot_name: plotFilter,
          search: searchQuery,
        });
        setLogs(serverLogs);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load scan history", "error");
    } finally {
      setLoading(false);
    }
  }, [diseaseFilter, statusFilter, plotFilter, searchQuery, showToast]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const handleDelete = async (id: number) => {
    try {
      await deleteScanLog(id);
      showToast("Scan removed from history.", "info");
      await loadHistory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to delete scan", "error");
    }
  };

  const combinedLogs: ScanLog[] = [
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
      review_status: "pending_review" as const,
      verified_label: null,
      reviewed_by: null,
      reviewed_at: null,
      review_notes: "",
      client_id: item.client_id,
      timestamp: item.timestamp,
    })),
    ...logs,
  ];

  const displayedLogs = expertOnly
    ? combinedLogs.filter((l) => l.review_status === "verified" || l.review_status === "overridden")
    : combinedLogs;

  const healthyCount = combinedLogs.filter((l) => (l.verified_label ?? l.disease) === "Healthy").length;
  const farmHealthPct = combinedLogs.length ? Math.round((healthyCount / combinedLogs.length) * 100) : 100;
  const expertRepliesCount = combinedLogs.filter(
    (l) => l.review_status === "verified" || l.review_status === "overridden"
  ).length;
  const pendingCount = combinedLogs.filter((l) => l.review_status === "pending_review").length;
  const knownPlots = Array.from(new Set(combinedLogs.map((l) => l.plot_name).filter(Boolean))) as string[];

  return (
    <RoleGuard allowedRoles={["farmer"]}>
      <div className="space-y-5">
        {/* Farm Health & Expert Feedback Summary */}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Farm Health Score</div>
            <div className="mt-1 text-2xl font-bold text-forest-700">{farmHealthPct}% Healthy</div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-amber-100">
              <div className="h-full rounded-full bg-forest-600" style={{ width: `${farmHealthPct}%` }} />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total My Scans</div>
            <div className="mt-1 text-2xl font-bold text-forest-700">{combinedLogs.length}</div>
            <div className="mt-1 text-xs text-slate-500">{healthyCount} healthy · {combinedLogs.length - healthyCount} diseased</div>
          </div>

          <button
            type="button"
            onClick={() => setExpertOnly((prev) => !prev)}
            className={`rounded-2xl border p-4 text-left shadow-sm transition ${
              expertOnly
                ? "border-forest-600 bg-forest-50"
                : "border-slate-200 bg-white hover:border-forest-500"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>Expert Replies</span>
              <Bell className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-1 text-2xl font-bold text-forest-700">{expertRepliesCount}</div>
            <div className="mt-1 text-xs font-medium text-forest-700">
              {expertOnly ? "Showing replies only (click to reset)" : "Click to filter agronomist replies"}
            </div>
          </button>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pending / Queued</div>
            <div className="mt-1 text-2xl font-bold text-amber-600">{pendingCount}</div>
            <div className="mt-1 text-xs text-slate-500">{offlineLogs.length} offline queued</div>
          </div>
        </section>

        {/* Map, Filters & Report Export */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-forest-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">Interaction History &amp; Field Map</h2>
                <p className="text-xs text-slate-500">
                  {isOnline ? "Synced with server" : "Offline mode"} · {displayedLogs.length} scans shown
                </p>
              </div>
            </div>

            <div className="print:hidden flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadFarmerCsv(displayedLogs)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                My CSV
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Report
              </button>
              <Link
                href="/farmer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-forest-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-forest-700"
              >
                <Camera className="h-4 w-4" />
                New Leaf Scan
              </Link>
            </div>
          </div>

          <div className="print:hidden mt-4 flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search plot, notes, or disease..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-3 text-sm outline-none focus:border-forest-600"
              />
            </div>

            <select
              aria-label="Filter by plot"
              value={plotFilter}
              onChange={(e) => setPlotFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">All Plots</option>
              {knownPlots.map((plot) => (
                <option key={plot} value={plot}>
                  {plot}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by disease"
              value={diseaseFilter}
              onChange={(e) => setDiseaseFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">All Diseases</option>
              <option value="Healthy">Healthy</option>
              <option value="Common Rust">Common Rust</option>
              <option value="Gray Leaf Spot">Gray Leaf Spot</option>
              <option value="Northern Leaf Blight">Northern Leaf Blight</option>
            </select>

            <select
              aria-label="Filter by review status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">All Statuses</option>
              <option value="auto_accepted">Auto Accepted</option>
              <option value="pending_review">Pending Review</option>
              <option value="verified">Verified</option>
              <option value="overridden">Overridden</option>
              <option value="retake_requested">Retake Requested</option>
            </select>
          </div>

          <div className="mt-4">
            <FieldMap logs={displayedLogs} />
          </div>
        </section>

        {/* Detailed Interaction Cards */}
        <section className="space-y-3">
          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading your scan history...
            </div>
          ) : displayedLogs.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No interactions match the active filter.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {displayedLogs.map((entry) => {
                const hasExpertReply =
                  entry.review_status === "verified" || entry.review_status === "overridden";
                return (
                  <article
                    key={entry.client_id ?? entry.id}
                    className={`flex gap-3 rounded-2xl border bg-white p-4 shadow-sm ${
                      hasExpertReply ? "border-forest-500/60" : "border-slate-200"
                    }`}
                  >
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
                        className="h-20 w-20 shrink-0 cursor-pointer rounded-xl border border-slate-200 object-cover hover:opacity-90"
                      />
                    ) : (
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-[11px] text-slate-400">
                        No photo
                      </div>
                    )}

                    <div className="flex flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900">
                              {entry.verified_label ?? entry.disease}{" "}
                              <span className="font-medium text-slate-500">({entry.confidence_pct}%)</span>
                            </h3>
                            <p className="text-xs text-slate-500">
                              {new Date(entry.timestamp).toLocaleString()}
                            </p>
                          </div>
                          {entry.id > 0 && (
                            <button
                              type="button"
                              onClick={() => void handleDelete(entry.id)}
                              aria-label="Delete scan"
                              className="print:hidden rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>

                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {entry.plot_name && (
                            <span className="rounded-full bg-forest-100 px-2 py-0.5 text-[11px] font-semibold text-forest-700">
                              Plot: {entry.plot_name}
                            </span>
                          )}
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              entry.id < 0 || entry.review_status === "pending_review"
                                ? "bg-amber-100 text-amber-800"
                                : entry.review_status === "retake_requested"
                                  ? "bg-rose-100 text-rose-700"
                                  : entry.review_status === "overridden"
                                    ? "bg-amber-100 text-amber-900"
                                    : "bg-forest-100 text-forest-700"
                            }`}
                          >
                            {entry.id < 0 ? "Queued Offline" : entry.review_status.replaceAll("_", " ")}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                            {entry.lat.toFixed(4)}, {entry.lng.toFixed(4)}
                          </span>
                        </div>

                        {entry.notes && (
                          <p className="mt-1.5 text-xs text-slate-600">
                            <strong>Notes:</strong> {entry.notes}
                          </p>
                        )}
                        {hasExpertReply && (
                          <div className="mt-2 rounded-lg border border-forest-100 bg-forest-50 px-2.5 py-1.5 text-xs text-forest-800">
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <strong>Agronomist ({entry.reviewed_by}):</strong>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  entry.review_urgency === "urgent"
                                    ? "bg-rose-600 text-white"
                                    : entry.review_urgency === "action_needed"
                                      ? "bg-amber-600 text-white"
                                      : "bg-forest-600 text-white"
                                }`}
                              >
                                {(entry.review_urgency ?? "monitor").replace("_", " ")}
                              </span>
                            </div>
                            <div className="mt-0.5">
                              {entry.review_notes || `Confirmed as ${entry.verified_label ?? entry.disease}.`}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <ImageLightbox
        src={lightbox?.src ?? null}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />
    </RoleGuard>
  );
}
