"use client";

import { useCallback, useEffect, useState } from "react";
import { ClipboardList, Search } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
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
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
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

          <select
            aria-label="Filter by action"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="all">All Actions</option>
            <option value="create_user">Create User</option>
            <option value="update_user">Update User</option>
            <option value="reset_user_password">Reset User Password</option>
            <option value="delete_user">Delete User</option>
            <option value="update_advice">Update Advice</option>
            <option value="update_model_settings">Update Model Settings</option>
            <option value="export_retraining_bundle">Export Retraining ZIP</option>
            <option value="delete_log">Delete Scan Log</option>
            <option value="clear_logs">Clear All Logs</option>
          </select>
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
