"use client";

import { useCallback, useEffect, useState } from "react";
import { Columns2, Download, Map as MapIcon, Printer, Search, ShieldCheck, Table as TableIcon, Trash2 } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CustomDatePicker } from "@/components/CustomDatePicker";
import { CustomSelect } from "@/components/CustomSelect";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { FieldMap } from "@/components/FieldMap";
import { ImageLightbox } from "@/components/ImageLightbox";
import { RoleGuard } from "@/components/RoleGuard";
import { clearAllLogs, deleteScanLog, downloadExportFile, fetchLogs } from "@/lib/api";
import type { ScanLog } from "@/lib/types";

type ConfirmAction =
  | { type: "delete_one"; id: number }
  | { type: "clear_all" }
  | { type: "export"; format: "csv" | "json" }
  | null;

export default function AdminLogsPage() {
  const { t, showToast } = useAppContext();
  const [logs, setLogs] = useState<ScanLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"split" | "map" | "table">("split");
  const [diseaseFilter, setDiseaseFilter] = useState("all");
  const [uncertainFilter, setUncertainFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [lightbox, setLightbox] = useState<{ src: string; caption: string } | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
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
    } finally {
      setLoading(false);
    }
  }, [diseaseFilter, uncertainFilter, searchQuery, startDate, endDate, showToast]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const handleConfirm = async () => {
    if (!confirmAction) return;
    const action = confirmAction;
    setConfirmAction(null);
    try {
      if (action.type === "delete_one") {
        await deleteScanLog(action.id);
        showToast(`Deleted scan #${action.id}.`, "info");
        await loadLogs();
      } else if (action.type === "clear_all") {
        await clearAllLogs();
        showToast("All field logs cleared.", "info");
        await loadLogs();
      } else if (action.type === "export") {
        await downloadExportFile(action.format, diseaseFilter);
        showToast(`Exported field logs (${action.format.toUpperCase()}).`, "success");
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Action failed", "error");
    }
  };

  const columns: Array<DataTableColumn<ScanLog>> = [
    {
      key: "id",
      header: "Scan",
      render: (row) => (
        <div className="flex items-center gap-2.5">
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
              className="h-10 w-10 cursor-pointer rounded-xl border border-slate-200 object-cover transition hover:opacity-85"
            />
          ) : (
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-xs text-slate-400">
              —
            </span>
          )}
          <span className="font-semibold text-slate-900">#{row.id}</span>
        </div>
      ),
    },
    {
      key: "farmer",
      header: "Farmer / Plot",
      render: (row) => (
        <div>
          <div className="font-medium text-slate-900">{row.farmer_name}</div>
          {row.plot_name && <div className="text-xs text-slate-500">{row.plot_name}</div>}
        </div>
      ),
    },
    {
      key: "disease",
      header: "Condition",
      render: (row) => (
        <div>
          <div className="font-semibold text-forest-700">{row.verified_label ?? row.disease}</div>
          <div className="text-xs text-slate-500">{row.confidence_pct}% confidence</div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <span
          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
            row.review_status === "pending_review"
              ? "bg-amber-100 text-amber-800"
              : row.review_status === "retake_requested"
                ? "bg-rose-100 text-rose-700"
                : "bg-forest-100 text-forest-700"
          }`}
        >
          {row.review_status.replaceAll("_", " ")}
        </span>
      ),
    },
    {
      key: "coords",
      header: "Coordinates",
      render: (row) => (
        <span className="text-xs text-slate-500">
          {row.lat.toFixed(4)}, {row.lng.toFixed(4)}
        </span>
      ),
    },
    {
      key: "timestamp",
      header: "Captured",
      render: (row) => <span className="text-xs text-slate-500">{new Date(row.timestamp).toLocaleString()}</span>,
    },
    {
      key: "action",
      header: "Action",
      align: "right",
      className: "print:hidden",
      render: (row) => (
        <button
          type="button"
          onClick={() => setConfirmAction({ type: "delete_one", id: row.id })}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
          aria-label={`Delete log ${row.id}`}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      ),
    },
  ];

  return (
    <RoleGuard allowedRoles={["super_admin"]}>
      <div className="space-y-6">
        {/* Header, Filters & View Switcher */}
        <section className="glass-card rounded-3xl p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-forest-100 text-forest-700">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">{t("navAdminLogs")}</h2>
                <p className="text-xs text-slate-500">
                  {logs.length} scan(s) matching filters · switch between Split, Map, or Table view.
                </p>
              </div>
            </div>

            <div className="print:hidden flex flex-wrap items-center gap-2">
              {/* View Switcher */}
              <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
                {[
                  { key: "split" as const, label: "Split", icon: Columns2 },
                  { key: "map" as const, label: "Map", icon: MapIcon },
                  { key: "table" as const, label: "Table", icon: TableIcon },
                ].map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setViewMode(tab.key)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                        viewMode === tab.key
                          ? "bg-white text-forest-700 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setConfirmAction({ type: "export", format: "csv" })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-forest-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-forest-700"
              >
                <Download className="h-3.5 w-3.5" />
                {t("exportCsv")}
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction({ type: "export", format: "json" })}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                {t("exportJson")}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Printer className="h-3.5 w-3.5" />
                {t("printReport")}
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction({ type: "clear_all" })}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                {t("clearAll")}
              </button>
            </div>
          </div>

          <div className="print:hidden mt-5 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                aria-label="Search logs"
                placeholder="Search farmer, disease, or notes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-forest-600"
              />
            </div>
            <CustomDatePicker
              ariaLabel="Start date"
              placeholder="Start date"
              value={startDate}
              onChange={setStartDate}
              className="w-full sm:w-44"
            />
            <CustomDatePicker
              ariaLabel="End date"
              placeholder="End date"
              value={endDate}
              onChange={setEndDate}
              className="w-full sm:w-44"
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
        </section>

        {/* Map & Table Presentation */}
        <div className={viewMode === "split" ? "grid gap-6 xl:grid-cols-12" : "space-y-6"}>
          {viewMode !== "table" && (
            <section
              className={`glass-card rounded-3xl p-5 sm:p-6 ${
                viewMode === "split" ? "xl:col-span-5" : ""
              }`}
            >
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Geotagged Field Map</h3>
                <span className="rounded-full bg-forest-100 px-2.5 py-0.5 text-[11px] font-semibold text-forest-700">
                  {logs.length} pins
                </span>
              </div>
              <FieldMap logs={logs} />
            </section>
          )}

          {viewMode !== "map" && (
            <section
              className={`glass-card rounded-3xl p-5 sm:p-6 ${
                viewMode === "split" ? "xl:col-span-7" : ""
              }`}
            >
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Detection Records</h3>
                <span className="text-xs text-slate-500">Click any leaf thumbnail to inspect</span>
              </div>
              <DataTable
                columns={columns}
                rows={logs}
                rowKey={(r) => r.id}
                loading={loading}
                loadingMessage="Loading field logs..."
                emptyMessage="No field detections match the active filter."
              />
            </section>
          )}
        </div>
      </div>

      <ImageLightbox
        src={lightbox?.src ?? null}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === "clear_all"
            ? "Clear All Field Logs?"
            : confirmAction?.type === "delete_one"
              ? `Delete Scan #${confirmAction.id}?`
              : `Export Field Logs (${confirmAction?.type === "export" ? confirmAction.format.toUpperCase() : ""})?`
        }
        message={
          confirmAction?.type === "clear_all"
            ? "This will permanently delete all recorded maize leaf scan logs across all users."
            : confirmAction?.type === "delete_one"
              ? "This scan record and its thumbnail will be permanently removed."
              : `Download ${logs.length} filtered field detection record(s) as ${confirmAction?.type === "export" ? confirmAction.format.toUpperCase() : ""}?`
        }
        confirmLabel={
          confirmAction?.type === "export"
            ? "Download Export"
            : confirmAction?.type === "clear_all"
              ? "Clear All"
              : "Delete Scan"
        }
        danger={confirmAction?.type !== "export"}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => void handleConfirm()}
      />
    </RoleGuard>
  );
}
