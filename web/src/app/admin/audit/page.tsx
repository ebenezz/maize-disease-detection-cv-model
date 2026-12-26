"use client";

import { useCallback, useEffect, useState } from "react";
import { ClipboardList, Search } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { CustomSelect } from "@/components/CustomSelect";
import { RoleGuard } from "@/components/RoleGuard";
import { fetchAuditLogs } from "@/lib/api";
import type { AuditLog } from "@/lib/types";

export default function AdminAuditPage() {
  const { showToast } = useAppContext();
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

  return (
    <RoleGuard allowedRoles={["super_admin"]}>
      <section className="glass-card rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-forest-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">System Audit Log</h2>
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

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2 pr-3">Actor</th>
                <th className="py-2 pr-3">Action</th>
                <th className="py-2 pr-3">Target</th>
                <th className="py-2 pr-3">Details</th>
                <th className="py-2">Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    Loading audit trail...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    No administrative actions recorded yet.
                  </td>
                </tr>
              ) : (
                logs.map((entry) => (
                  <tr key={entry.id} className="border-b border-slate-100">
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{entry.actor_name}</td>
                    <td className="py-2.5 pr-3">
                      <span className="rounded-full bg-forest-100 px-2.5 py-0.5 text-xs font-semibold text-forest-700">
                        {entry.action.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-slate-700">{entry.target || "—"}</td>
                    <td className="py-2.5 pr-3 text-xs text-slate-600">{entry.details || "—"}</td>
                    <td className="py-2.5 text-xs text-slate-500">
                      {new Date(entry.timestamp).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </RoleGuard>
  );
}
