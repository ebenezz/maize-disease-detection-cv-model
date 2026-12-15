"use client";

import { useCallback, useEffect, useState } from "react";
import { Cpu, Download, Save, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import { FieldMap } from "@/components/FieldMap";
import { RoleGuard } from "@/components/RoleGuard";
import {
  clearAllLogs,
  createAdminUser,
  deleteScanLog,
  downloadExportFile,
  fetchAdviceMap,
  fetchAnalytics,
  fetchLogs,
  fetchModelInfo,
  fetchUsers,
  updateAdviceEntry,
} from "@/lib/api";
import type { AdviceEntry, AnalyticsSummary, ModelInfo, Role, ScanLog, Severity, User } from "@/lib/types";

export default function AdminPage() {
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [logs, setLogs] = useState<ScanLog[]>([]);
  const [diseaseFilter, setDiseaseFilter] = useState("all");
  const [uncertainFilter, setUncertainFilter] = useState("all");
  const [adviceMap, setAdviceMap] = useState<Record<string, AdviceEntry>>({});
  const [selectedDisease, setSelectedDisease] = useState("Healthy");
  const [adviceForm, setAdviceForm] = useState({
    display_name: "",
    severity: "none" as Severity,
    summary: "",
    symptomsText: "",
    treatmentText: "",
  });
  const [adviceSavedMsg, setAdviceSavedMsg] = useState("");
  const [modelInfo, setModelInfo] = useState<ModelInfo | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [newUser, setNewUser] = useState({ name: "", email: "", password: "", role: "farmer" as Role });
  const [userMsg, setUserMsg] = useState("");

  const loadDashboard = useCallback(async () => {
    const [summary, filteredLogs, advice, info, userList] = await Promise.all([
      fetchAnalytics(),
      fetchLogs({
        disease: diseaseFilter,
        uncertain: uncertainFilter === "all" ? undefined : uncertainFilter === "true",
      }),
      fetchAdviceMap(),
      fetchModelInfo(),
      fetchUsers(),
    ]);
    setAnalytics(summary);
    setLogs(filteredLogs);
    setAdviceMap(advice);
    setModelInfo(info);
    setUsers(userList);
  }, [diseaseFilter, uncertainFilter]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    const entry = adviceMap[selectedDisease];
    if (!entry) return;
    setAdviceForm({
      display_name: entry.display_name,
      severity: entry.severity,
      summary: entry.summary,
      symptomsText: entry.symptoms.join("\n"),
      treatmentText: entry.treatment.join("\n"),
    });
  }, [selectedDisease, adviceMap]);

  const handleSaveAdvice = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdviceSavedMsg("");
    await updateAdviceEntry(selectedDisease, {
      display_name: adviceForm.display_name,
      severity: adviceForm.severity,
      summary: adviceForm.summary,
      symptoms: adviceForm.symptomsText.split("\n").map((s) => s.trim()).filter(Boolean),
      treatment: adviceForm.treatmentText.split("\n").map((s) => s.trim()).filter(Boolean),
    });
    setAdviceSavedMsg(`Updated advice for ${selectedDisease}.`);
    await loadDashboard();
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserMsg("");
    await createAdminUser(newUser);
    setNewUser({ name: "", email: "", password: "", role: "farmer" });
    setUserMsg("Created new user account.");
    await loadDashboard();
  };

  return (
    <RoleGuard allowedRoles={["super_admin"]}>
      <div className="space-y-6">
        {/* 1. Analytics Summary Cards */}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            { label: "Total Scans", value: analytics?.total_scans ?? 0 },
            {
              label: "Healthy vs Diseased",
              value: `${analytics?.healthy_count ?? 0} / ${analytics?.diseased_count ?? 0}`,
            },
            { label: "Uncertain (< 65%)", value: analytics?.uncertain_count ?? 0 },
            { label: "Pending Review", value: analytics?.pending_review_count ?? 0 },
            { label: "Top Disease", value: analytics?.most_common_disease ?? "—" },
          ].map((card) => (
            <div key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {card.label}
              </div>
              <div className="mt-1 text-xl font-bold text-forest-700">{card.value}</div>
            </div>
          ))}
        </section>

        {/* 2. Synced Map + Filterable Table + CSV/JSON Exports */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-forest-600" />
              <h2 className="text-base font-bold text-slate-900">Field Detections & Map Analytics</h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by disease"
                value={diseaseFilter}
                onChange={(e) => setDiseaseFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="all">All Diseases</option>
                <option value="Healthy">Healthy</option>
                <option value="Common Rust">Common Rust</option>
                <option value="Gray Leaf Spot">Gray Leaf Spot</option>
                <option value="Northern Leaf Blight">Northern Leaf Blight</option>
              </select>

              <select
                aria-label="Filter by confidence"
                value={uncertainFilter}
                onChange={(e) => setUncertainFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
              >
                <option value="all">All Confidence</option>
                <option value="true">Uncertain Only</option>
                <option value="false">Confident Only</option>
              </select>

              <button
                type="button"
                onClick={() => void downloadExportFile("csv", diseaseFilter)}
                className="inline-flex items-center gap-1 rounded-lg bg-forest-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-700"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => void downloadExportFile("json", diseaseFilter)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => void clearAllLogs().then(loadDashboard)}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
              >
                Clear All
              </button>
            </div>
          </div>

          <div className="mt-4">
            <FieldMap logs={logs} />
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <th className="py-2 pr-3">ID</th>
                  <th className="py-2 pr-3">Farmer</th>
                  <th className="py-2 pr-3">Disease</th>
                  <th className="py-2 pr-3">Confidence</th>
                  <th className="py-2 pr-3">Review Status</th>
                  <th className="py-2 pr-3">Coordinates</th>
                  <th className="py-2 pr-3">Timestamp</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-4 text-center text-slate-500">
                      No field detections match the active filter.
                    </td>
                  </tr>
                ) : (
                  logs.map((row) => (
                    <tr key={row.id} className="border-b border-slate-100">
                      <td className="py-2 pr-3 font-medium">#{row.id}</td>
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
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={() => void deleteScanLog(row.id).then(loadDashboard)}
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

        {/* 3. Treatment Advice Editor & Model Status */}
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">Treatment Advice Manager</h2>
            <form onSubmit={handleSaveAdvice} className="mt-3 space-y-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-600">
                  Disease Class
                  <select
                    value={selectedDisease}
                    onChange={(e) => setSelectedDisease(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800"
                  >
                    {Object.keys(adviceMap).map((key) => (
                      <option key={key} value={key}>
                        {key}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-xs font-semibold text-slate-600">
                  Severity
                  <select
                    value={adviceForm.severity}
                    onChange={(e) =>
                      setAdviceForm((prev) => ({ ...prev, severity: e.target.value as Severity }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-800"
                  >
                    <option value="none">None</option>
                    <option value="low">Low</option>
                    <option value="moderate">Moderate</option>
                    <option value="high">High</option>
                  </select>
                </label>
              </div>

              <label className="block text-xs font-semibold text-slate-600">
                Summary
                <textarea
                  rows={2}
                  value={adviceForm.summary}
                  onChange={(e) => setAdviceForm((prev) => ({ ...prev, summary: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm text-slate-800"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-600">
                Symptoms (one per line)
                <textarea
                  rows={3}
                  value={adviceForm.symptomsText}
                  onChange={(e) => setAdviceForm((prev) => ({ ...prev, symptomsText: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm text-slate-800"
                />
              </label>

              <label className="block text-xs font-semibold text-slate-600">
                Treatment Steps (one per line)
                <textarea
                  rows={3}
                  value={adviceForm.treatmentText}
                  onChange={(e) => setAdviceForm((prev) => ({ ...prev, treatmentText: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm text-slate-800"
                />
              </label>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-forest-600 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-700"
              >
                <Save className="h-4 w-4" />
                Save Advice
              </button>
              {adviceSavedMsg && <p className="text-xs font-semibold text-forest-700">{adviceSavedMsg}</p>}
            </form>
          </section>

          <div className="space-y-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2">
                <Cpu className="h-5 w-5 text-forest-600" />
                <h2 className="text-base font-bold text-slate-900">Model Status Panel</h2>
              </div>
              {modelInfo && (
                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <dt className="text-slate-500">Model</dt>
                  <dd className="font-semibold">{modelInfo.model_name}</dd>
                  <dt className="text-slate-500">Active Mode</dt>
                  <dd className="font-semibold">{modelInfo.model_mode}</dd>
                  <dt className="text-slate-500">Version</dt>
                  <dd className="font-semibold">{modelInfo.version}</dd>
                  <dt className="text-slate-500">Confidence Threshold</dt>
                  <dd className="font-semibold">{Math.round(modelInfo.confidence_threshold * 100)}%</dd>
                  <dt className="text-slate-500">TFLite Export Ready</dt>
                  <dd className="font-semibold">{modelInfo.tflite_exists ? "Yes" : "Not trained yet"}</dd>
                  <dt className="text-slate-500">Classes</dt>
                  <dd className="font-semibold">{modelInfo.classes.join(", ")}</dd>
                </dl>
              )}
            </section>

            {/* 4. RBAC User Management */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-forest-600" />
                <h2 className="text-base font-bold text-slate-900">RBAC User Management</h2>
              </div>

              <form onSubmit={handleCreateUser} className="mt-3 grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  placeholder="Full name"
                  value={newUser.name}
                  onChange={(e) => setNewUser((p) => ({ ...p, name: e.target.value }))}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
                <input
                  type="email"
                  required
                  placeholder="Email"
                  value={newUser.email}
                  onChange={(e) => setNewUser((p) => ({ ...p, email: e.target.value }))}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="Password (min 6 chars)"
                  value={newUser.password}
                  onChange={(e) => setNewUser((p) => ({ ...p, password: e.target.value }))}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser((p) => ({ ...p, role: e.target.value as Role }))}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                >
                  <option value="farmer">Farmer</option>
                  <option value="agronomist">Agronomist</option>
                  <option value="super_admin">Super Admin</option>
                </select>
                <button
                  type="submit"
                  className="sm:col-span-2 rounded-lg bg-forest-600 py-2 text-xs font-semibold text-white hover:bg-forest-700"
                >
                  Create User
                </button>
              </form>
              {userMsg && <p className="mt-2 text-xs font-semibold text-forest-700">{userMsg}</p>}

              <ul className="mt-3 space-y-1 text-xs text-slate-700">
                {users.map((u) => (
                  <li key={u.id} className="flex justify-between rounded bg-slate-50 px-2.5 py-1.5">
                    <span>
                      <strong>{u.name}</strong> ({u.email})
                    </span>
                    <span className="font-semibold uppercase text-forest-700">{u.role}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </RoleGuard>
  );
}
