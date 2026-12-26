"use client";

import { useCallback, useEffect, useState } from "react";
import { ClipboardList, Search } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { CustomSelect } from "@/components/CustomSelect";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { RoleGuard } from "@/components/RoleGuard";
import { fetchAuditLogs } from "@/lib/api";
import type { AuditLog } from "@/lib/types";

export default function AdminAuditPage() {
  const { t, showToast } = useAppContext();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [actionFilter, setActionFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await fetchAuditLogs({ action: actionFilter, search: searchQuery });
      setLogs(rows);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load audit log", "error");
    } finally {
      setLoading(false);
    }
  }, [actionFilter, searchQuery, showToast]);

  useEffect(() => {
    void loadAudit();
  }, [loadAudit]);

  const columns: Array<DataTableColumn<AuditLog>> = [
    {
      key: "actor",
      header: "Actor",
      render: (entry) => <span className="font-semibold text-slate-900">{entry.actor_name}</span>,
    },
    {
      key: "action",
      header: "Action",
      render: (entry) => (
        <span className="rounded-full bg-forest-100 px-2.5 py-0.5 text-xs font-semibold text-forest-700">
          {entry.action.replaceAll("_", " ")}
        </span>
      ),
    },
    {
      key: "target",
      header: "Target",
      render: (entry) => <span className="font-medium text-slate-700">{entry.target || "—"}</span>,
    },
    {
      key: "details",
      header: "Details",
      render: (entry) => <span className="text-xs text-slate-600">{entry.details || "—"}</span>,
    },
    {
      key: "timestamp",
      header: "Timestamp",
      render: (entry) => <span className="text-xs text-slate-500">{new Date(entry.timestamp).toLocaleString()}</span>,
    },
  ];

  return (
    <RoleGuard allowedRoles={["super_admin"]}>
      <section className="glass-card rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-forest-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">{t("auditLogTitle")}</h2>
              <p className="text-xs text-slate-500">
                Tracks administrative actions across user accounts, advice updates, model settings, and exports.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search actor, target, or details..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-3 text-sm outline-none focus:border-forest-600"
            />
          </div>

          <CustomSelect
            ariaLabel="Filter by action"
            value={actionFilter}
            onChange={setActionFilter}
            className="w-full sm:w-52"
            options={[
              { value: "all", label: "All Actions" },
              { value: "create_user", label: "Create User" },
              { value: "update_user", label: "Update User" },
              { value: "reset_user_password", label: "Reset User Password" },
              { value: "delete_user", label: "Delete User" },
              { value: "update_advice", label: "Update Advice" },
              { value: "update_model_settings", label: "Update Model Settings" },
              { value: "export_retraining_bundle", label: "Export Retraining ZIP" },
              { value: "delete_log", label: "Delete Scan Log" },
              { value: "clear_logs", label: "Clear All Logs" },
            ]}
          />
        </div>

        <div className="mt-5">
          <DataTable
            columns={columns}
            rows={logs}
            rowKey={(entry) => entry.id}
            loading={loading}
            loadingMessage="Loading audit trail..."
            emptyMessage="No administrative actions recorded yet."
            minWidthClass="min-w-[600px]"
          />
        </div>
      </section>
    </RoleGuard>
  );
}
