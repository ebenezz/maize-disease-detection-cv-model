"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Printer, Search, ShieldCheck, Trash2 } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CustomSelect } from "@/components/CustomSelect";
import { FieldMap } from "@/components/FieldMap";
import { ImageLightbox } from "@/components/ImageLightbox";
import { RoleGuard } from "@/components/RoleGuard";
import { clearAllLogs, deleteScanLog, downloadExportFile, fetchLogs } from "@/lib/api";
import type { ScanLog } from "@/lib/types";

export default function AdminLogsPage() {
  const { showToast } = useAppContext();
  const [logs, setLogs] = useState<ScanLog[]>([]);
  const [diseaseFilter, setDiseaseFilter] = useState("all");
  const [uncertainFilter, setUncertainFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{ src: string; caption: string } | null>(null);

  const loadLogs = useCallback(async () => {
    try {
      const rows = await fetchLogs({
        disease: diseaseFilter,
        uncertain: uncertainFilter === "all" ? undefined : uncertainFilter === "true",
        search: searchQuery,
        start_date: startDate,
        end_date: endDate,
      });
      setLogs(rows);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load field logs", "error");
    }
  }, [diseaseFilter, uncertainFilter, searchQuery, startDate, endDate, showToast]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <RoleGuard allowedRoles={["super_admin"]}>
      <div className="space-y-5">
        <section className="glass-card rounded-3xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-forest-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">Field Detections &amp; Map</h2>
                <p className="text-xs text-slate-500">Filter, inspect leaf photos, and export regional field logs.</p>
              </div>
            </div>

            <div className="print:hidden flex flex-wrap items-center gap-2">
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
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Report
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                Clear All
              </button>
            </div>
          </div>

          <div className="print:hidden mt-4 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                aria-label="Search logs"
                placeholder="Search farmer, disease, or notes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-sm outline-none focus:border-forest-600"
              />
            </div>
            <input
              type="date"
              aria-label="Start date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
            />
            <input
              type="date"
              aria-label="End date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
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
              ariaLabel="Filter by confidence"
              value={uncertainFilter}
              onChange={setUncertainFilter}
              className="w-full sm:w-40"
              options={[
                { value: "all", label: "All Confidence" },
                { value: "true", label: "Uncertain Only" },
                { value: "false", label: "Confident Only" },
              ]}
            />
          </div>

          <div className="mt-4">
            <FieldMap logs={logs} />
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2 pr-3">ID</th>
                  <th className="py-2 pr-3">Leaf</th>
                  <th className="py-2 pr-3">Farmer</th>
                  <th className="py-2 pr-3">Disease</th>
                  <th className="py-2 pr-3">Confidence</th>
                  <th className="py-2 pr-3">Review Status</th>
                  <th className="py-2 pr-3">Coordinates</th>
                  <th className="py-2 pr-3">Timestamp</th>
                  <th className="print:hidden py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-6 text-center text-slate-500">
                      No field detections match the active filter.
                    </td>
                  </tr>
                ) : (
                  logs.map((row) => (
                    <tr key={row.id} className="border-b border-slate-100">
                      <td className="py-2 pr-3 font-medium">#{row.id}</td>
                      <td className="py-2 pr-3">
                        {row.image_data_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={row.image_data_url}
                            alt={`Scan ${row.id}`}
                            onClick={() =>
                              setLightbox({
                                src: row.image_data_url!,
                                caption: `Scan #${row.id} · ${row.verified_label ?? row.disease} (${row.confidence_pct}%)`,
                              })
                            }
                            className="h-9 w-9 cursor-pointer rounded-md border border-slate-200 object-cover"
                          />
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2 pr-3">{row.farmer_name}</td>
                      <td className="py-2 pr-3 font-semibold text-forest-700">
                        {row.verified_label ?? row.disease}
                      </td>
                      <td className="py-2 pr-3">{row.confidence_pct}%</td>
                      <td className="py-2 pr-3">{row.review_status.replace("_", " ")}</td>
                      <td className="py-2 pr-3 text-xs text-slate-500">
                        {row.lat.toFixed(4)}, {row.lng.toFixed(4)}
                      </td>
                      <td className="py-2 pr-3 text-xs text-slate-500">
                        {new Date(row.timestamp).toLocaleString()}
                      </td>
                      <td className="print:hidden py-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            void deleteScanLog(row.id).then(() => {
                              showToast(`Deleted scan #${row.id}.`, "info");
                              return loadLogs();
                            })
                          }
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          aria-label={`Delete log ${row.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <ImageLightbox
        src={lightbox?.src ?? null}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />
      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear All Field Logs?"
        message="This will permanently delete all recorded maize leaf scan logs across all users."
        confirmLabel="Clear All"
        danger
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          setConfirmClearOpen(false);
          void clearAllLogs()
            .then(() => {
              showToast("All field logs cleared.", "info");
              return loadLogs();
            })
            .catch((err) => showToast(err instanceof Error ? err.message : "Failed to clear logs", "error"));
        }}
      />
    </RoleGuard>
  );
}
