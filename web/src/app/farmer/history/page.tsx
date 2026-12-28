"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Bell, Camera, Download, History, Printer, Search, Trash2 } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CustomSelect } from "@/components/CustomSelect";
import { FieldMap } from "@/components/FieldMap";
import { ImageLightbox } from "@/components/ImageLightbox";
import { RoleGuard } from "@/components/RoleGuard";
import { deleteScanLog, fetchLogs } from "@/lib/api";
import { listOfflineLogs } from "@/lib/offlineQueue";
import { useTranslatedMap } from "@/lib/useTranslate";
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

function FarmerHistoryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, lang, isOnline, t, showToast } = useAppContext();
  const [logs, setLogs] = useState<ScanLog[]>([]);
  const [offlineLogs, setOfflineLogs] = useState<OfflinePendingLog[]>([]);
  const trDynamic = useTranslatedMap(
    logs.flatMap((l) => [l.notes, l.review_notes]),
    lang
  );
  const [diseaseFilter, setDiseaseFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [plotFilter, setPlotFilter] = useState("all");
  const [expertOnly, setExpertOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [deleteLogId, setDeleteLogId] = useState<number | null>(null);

  const scanParam = searchParams.get("scan");
  const parsedScan = scanParam ? Number(scanParam) : NaN;
  const highlightedScanId = Number.isFinite(parsedScan) && parsedScan > 0 ? parsedScan : null;
  const selectedScan = highlightedScanId
    ? logs.find((item) => item.id === highlightedScanId) ?? null
    : null;

  useEffect(() => {
    if (!highlightedScanId || loading) return;
    const el = document.getElementById(`scan-${highlightedScanId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [highlightedScanId, loading]);
  const [confirmExportOpen, setConfirmExportOpen] = useState(false);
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
      {selectedScan ? (
        <div className="space-y-6">
          {/* Detail Screen Header */}
          <section className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-3xl p-5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => router.push("/farmer/history")}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                All History
              </button>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-forest-700">
                  Scan #{selectedScan.id}
                </div>
                <h2 className="text-lg font-bold text-slate-900">
                  {selectedScan.verified_label ?? selectedScan.disease}{" "}
                  <span className="font-medium text-slate-500">({selectedScan.confidence_pct}%)</span>
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="print:hidden inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" />
                {t("printReport")}
              </button>
              <button
                type="button"
                onClick={() => setDeleteLogId(selectedScan.id)}
                className="print:hidden inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </div>
          </section>

          {/* Detail Screen Content */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="glass-card space-y-4 rounded-3xl p-6 lg:col-span-6">
              {selectedScan.image_data_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={selectedScan.image_data_url}
                  alt={selectedScan.disease}
                  onClick={() =>
                    setLightbox({
                      src: selectedScan.image_data_url!,
                      caption: `${selectedScan.verified_label ?? selectedScan.disease} (${selectedScan.confidence_pct}%)`,
                    })
                  }
                  className="max-h-80 w-full cursor-pointer rounded-2xl border border-slate-200 object-cover"
                />
              ) : (
                <div className="flex h-56 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-400">
                  No leaf photo stored
                </div>
              )}

              <div className="flex flex-wrap gap-2 text-xs">
                {selectedScan.plot_name && (
                  <span className="rounded-full bg-forest-100 px-3 py-1 font-semibold text-forest-700">
                    Plot: {selectedScan.plot_name}
                  </span>
                )}
                <span className="rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-700">
                  {new Date(selectedScan.timestamp).toLocaleString()}
                </span>
                <span className="rounded-full bg-forest-50 px-3 py-1 font-semibold capitalize text-forest-700">
                  {selectedScan.review_status.replaceAll("_", " ")}
                </span>
                <span className="rounded-full bg-slate-100 px-3 py-1 font-medium text-slate-600">
                  GPS: {selectedScan.lat.toFixed(4)}, {selectedScan.lng.toFixed(4)}
                </span>
              </div>

              {selectedScan.notes && (
                <div className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-700">
                  <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Field Notes
                  </div>
                  <p className="mt-1">{trDynamic(selectedScan.notes)}</p>
                </div>
              )}

              {selectedScan.reviewed_by && (
                <div className="rounded-2xl border border-forest-100 bg-forest-50 p-4 text-sm text-forest-900">
                  <div className="text-xs font-bold uppercase tracking-wide text-forest-700">
                    Agronomist ({selectedScan.reviewed_by})
                  </div>
                  <p className="mt-1">
                    {selectedScan.review_notes
                      ? trDynamic(selectedScan.review_notes)
                      : `Confirmed as ${selectedScan.verified_label ?? selectedScan.disease}.`}
                  </p>
                </div>
              )}
            </section>

            <section className="glass-card rounded-3xl p-6 lg:col-span-6">
              <h3 className="mb-3 text-base font-bold text-slate-900">Scan Location</h3>
              <FieldMap logs={[selectedScan]} />
            </section>
          </div>
        </div>
      ) : (
      <div className="space-y-5">
        {/* Farm Health & Expert Feedback Summary */}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="glass-card rounded-3xl p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("farmHealthScore")}</div>
            <div className="mt-1 text-2xl font-bold text-forest-700">{farmHealthPct}% Healthy</div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-amber-100">
              <div className="h-full rounded-full bg-forest-600" style={{ width: `${farmHealthPct}%` }} />
            </div>
          </div>

          <div className="glass-card rounded-3xl p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("totalMyScans")}</div>
            <div className="mt-1 text-2xl font-bold text-forest-700">{combinedLogs.length}</div>
            <div className="mt-1 text-xs text-slate-500">{healthyCount} healthy · {combinedLogs.length - healthyCount} diseased</div>
          </div>

          <button
            type="button"
            onClick={() => setExpertOnly((prev) => !prev)}
            className={`glass-card rounded-3xl p-4 text-left transition ${
              expertOnly
                ? "ring-2 ring-forest-600"
                : "hover:ring-1 hover:ring-forest-500"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
              <span>{t("expertReplies")}</span>
              <Bell className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-1 text-2xl font-bold text-forest-700">{expertRepliesCount}</div>
            <div className="mt-1 text-xs font-medium text-forest-700">
              {expertOnly ? "Showing replies only (click to reset)" : "Click to filter agronomist replies"}
            </div>
          </button>

          <div className="glass-card rounded-3xl p-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t("pendingQueued")}</div>
            <div className="mt-1 text-2xl font-bold text-amber-600">{pendingCount}</div>
            <div className="mt-1 text-xs text-slate-500">{offlineLogs.length} offline queued</div>
          </div>
        </section>

        {/* Map, Filters & Report Export */}
        <section className="glass-card rounded-3xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-forest-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">{t("historyTitle")}</h2>
                <p className="text-xs text-slate-500">
                  {isOnline ? t("online") : t("offline")} · {displayedLogs.length} scans
                </p>
              </div>
            </div>

            <div className="print:hidden flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmExportOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                {t("myCsv")}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" />
                {t("printReport")}
              </button>
              <Link
                href="/farmer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-forest-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-forest-700"
              >
                <Camera className="h-4 w-4" />
                {t("newLeafScan")}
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

            <CustomSelect
              ariaLabel="Filter by plot"
              value={plotFilter}
              onChange={setPlotFilter}
              className="w-full sm:w-40"
              options={[
                { value: "all", label: "All Plots" },
                ...knownPlots.map((plot) => ({ value: plot, label: plot })),
              ]}
            />

            <CustomSelect
              ariaLabel="Filter by disease"
              value={diseaseFilter}
              onChange={setDiseaseFilter}
              className="w-full sm:w-44"
              options={[
                { value: "all", label: "All Diseases" },
                { value: "Healthy", label: "Healthy" },
                { value: "Common Rust", label: "Common Rust" },
                { value: "Gray Leaf Spot", label: "Gray Leaf Spot" },
                { value: "Northern Leaf Blight", label: "Northern Leaf Blight" },
              ]}
            />

            <CustomSelect
              ariaLabel="Filter by review status"
              value={statusFilter}
              onChange={setStatusFilter}
              className="w-full sm:w-44"
              options={[
                { value: "all", label: "All Statuses" },
                { value: "auto_accepted", label: "Auto Accepted" },
                { value: "pending_review", label: "Pending Review" },
                { value: "verified", label: "Verified" },
                { value: "overridden", label: "Overridden" },
                { value: "retake_requested", label: "Retake Requested" },
              ]}
            />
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
                const isHighlighted = highlightedScanId === entry.id;
                return (
                  <article
                    id={entry.id > 0 ? `scan-${entry.id}` : undefined}
                    key={entry.client_id ?? entry.id}
                    className={`glass-card flex gap-3 rounded-3xl p-4 transition ${
                      isHighlighted
                        ? "bg-forest-50/60 ring-2 ring-forest-600 shadow-lg"
                        : hasExpertReply
                          ? "ring-1 ring-forest-500/60"
                          : ""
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
                              onClick={() => setDeleteLogId(entry.id)}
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
                              {entry.review_notes
                                ? trDynamic(entry.review_notes)
                                : `Confirmed as ${entry.verified_label ?? entry.disease}.`}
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
      )}

      <ImageLightbox
        src={lightbox?.src ?? null}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />
      <ConfirmDialog
        open={deleteLogId !== null}
        title="Delete Scan?"
        message="Are you sure you want to remove this scan from your interaction history?"
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteLogId(null)}
        onConfirm={() => {
          const id = deleteLogId;
          setDeleteLogId(null);
          if (id !== null) void handleDelete(id);
        }}
      />
      <ConfirmDialog
        open={confirmExportOpen}
        title="Download Farm Report (CSV)?"
        message={`Export ${displayedLogs.length} scan record(s) from your farm history as CSV?`}
        confirmLabel="Download CSV"
        onCancel={() => setConfirmExportOpen(false)}
        onConfirm={() => {
          setConfirmExportOpen(false);
          downloadFarmerCsv(displayedLogs);
          showToast("Downloaded farm report CSV.", "success");
        }}
      />
    </RoleGuard>
  );
}

export default function FarmerHistoryPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">Loading scan history...</div>
      }
    >
      <FarmerHistoryContent />
    </Suspense>
  );
}
