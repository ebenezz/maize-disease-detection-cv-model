"use client";

import { useCallback, useEffect, useState } from "react";
import { BookOpen, CheckCircle2, Eye, Plus, Save, Trash2, X } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { RoleGuard } from "@/components/RoleGuard";
import { fetchAdviceMap, updateAdviceEntry } from "@/lib/api";
import type { AdviceEntry, Severity } from "@/lib/types";

const SEVERITY_OPTIONS: Array<{ value: Severity; label: string }> = [
  { value: "none", label: "None" },
  { value: "low", label: "Low" },
  { value: "moderate", label: "Moderate" },
  { value: "high", label: "High" },
];

export default function AdminAdvicePage() {
  const { showToast } = useAppContext();
  const [adviceMap, setAdviceMap] = useState<Record<string, AdviceEntry>>({});
  const [loading, setLoading] = useState(true);

  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [severity, setSeverity] = useState<Severity>("none");
  const [summary, setSummary] = useState("");
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [treatment, setTreatment] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const loadAdvice = useCallback(async () => {
    setLoading(true);
    try {
      setAdviceMap(await fetchAdviceMap());
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load advice", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadAdvice();
  }, [loadAdvice]);

  const openDetails = (key: string) => {
    const entry = adviceMap[key];
    if (!entry) return;
    setActiveKey(key);
    setDisplayName(entry.display_name);
    setSeverity(entry.severity);
    setSummary(entry.summary);
    setSymptoms(entry.symptoms.length ? entry.symptoms : [""]);
    setTreatment(entry.treatment.length ? entry.treatment : [""]);
  };

  const handleSaveAdvice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeKey) return;
    if (!displayName.trim()) {
      showToast("Display name is required.", "error");
      return;
    }
    if (!summary.trim()) {
      showToast("Clinical summary is required.", "error");
      return;
    }
    setSaving(true);
    try {
      await updateAdviceEntry(activeKey, {
        display_name: displayName,
        severity,
        summary,
        symptoms: symptoms.map((s) => s.trim()).filter(Boolean),
        treatment: treatment.map((t) => t.trim()).filter(Boolean),
      });
      showToast(`Saved treatment protocol for ${activeKey}.`, "success");
      setActiveKey(null);
      await loadAdvice();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save advice", "error");
    } finally {
      setSaving(false);
    }
  };

  const updateListItem = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    index: number,
    value: string
  ) => {
    setter((prev) => prev.map((item, i) => (i === index ? value : item)));
  };

  const removeListItem = (setter: React.Dispatch<React.SetStateAction<string[]>>, index: number) => {
    setter((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : [""]));
  };

  const diseaseKeys = Object.keys(adviceMap);

  const columns: Array<DataTableColumn<string>> = [
    {
      key: "condition",
      header: "Condition",
      render: (key) => <span className="font-semibold text-slate-900">{adviceMap[key].display_name}</span>,
    },
    {
      key: "severity",
      header: "Severity",
      render: (key) => {
        const entry = adviceMap[key];
        return (
          <span
            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
              entry.severity === "high"
                ? "bg-rose-100 text-rose-700"
                : entry.severity === "moderate"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-forest-100 text-forest-700"
            }`}
          >
            {entry.severity}
          </span>
        );
      },
    },
    {
      key: "summary",
      header: "Summary",
      className: "max-w-xs",
      render: (key) => <p className="line-clamp-2 text-xs text-slate-600">{adviceMap[key].summary}</p>,
    },
    {
      key: "symptoms",
      header: "Symptoms",
      render: (key) => <span className="text-xs font-medium text-slate-700">{adviceMap[key].symptoms.length}</span>,
    },
    {
      key: "steps",
      header: "Steps",
      render: (key) => <span className="text-xs font-medium text-slate-700">{adviceMap[key].treatment.length}</span>,
    },
    {
      key: "updated",
      header: "Last Updated",
      render: (key) => (
        <span className="text-xs text-slate-500">
          {adviceMap[key].updated_at ? new Date(adviceMap[key].updated_at!).toLocaleDateString() : "—"}
        </span>
      ),
    },
    {
      key: "action",
      header: "Action",
      align: "right",
      render: (key) => (
        <button
          type="button"
          onClick={() => openDetails(key)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-forest-600 hover:bg-forest-50 hover:text-forest-700"
        >
          <Eye className="h-3.5 w-3.5" />
          Details
        </button>
      ),
    },
  ];

  return (
    <RoleGuard allowedRoles={["super_admin"]}>
      <section className="glass-card rounded-3xl p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest-100 text-forest-700">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Treatment Advice Catalog</h2>
              <p className="text-xs text-slate-500">
                Clinical protocols displayed to farmers after leaf diagnosis ({diseaseKeys.length} conditions).
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5">
          <DataTable
            columns={columns}
            rows={diseaseKeys}
            rowKey={(key) => key}
            loading={loading}
            loadingMessage="Loading treatment catalog..."
            emptyMessage="No treatment advice entries found."
          />
        </div>
      </section>

      {/* Details & Edit Modal */}
      {activeKey && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setActiveKey(null)}
        >
          <form
            noValidate
            onSubmit={handleSaveAdvice}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">{displayName || activeKey}</h3>
                <p className="text-xs text-slate-500">View and update clinical symptoms &amp; treatment steps</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveKey(null)}
                aria-label="Close details"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-700">
                  Display Name
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-forest-600"
                  />
                </label>

                <div className="text-xs font-semibold text-slate-700">
                  <span>Severity Level</span>
                  <div className="mt-1.5 flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                    {SEVERITY_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setSeverity(opt.value)}
                        className={`flex-1 rounded-lg py-1.5 text-xs font-semibold transition ${
                          severity === opt.value
                            ? "bg-white text-forest-700 shadow-xs"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                Clinical Summary
                <textarea
                  rows={2}
                  required
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-forest-600"
                />
              </label>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Diagnostic Symptoms</span>
                  <button
                    type="button"
                    onClick={() => setSymptoms((prev) => [...prev, ""])}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                </div>
                <div className="space-y-2">
                  {symptoms.map((sym, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-forest-600" />
                      <input
                        type="text"
                        value={sym}
                        onChange={(e) => updateListItem(setSymptoms, idx, e.target.value)}
                        placeholder={`Symptom ${idx + 1}`}
                        className="flex-1 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-900 outline-none focus:border-forest-600 focus:bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => removeListItem(setSymptoms, idx)}
                        aria-label="Remove symptom"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Recommended Treatment Steps</span>
                  <button
                    type="button"
                    onClick={() => setTreatment((prev) => [...prev, ""])}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                </div>
                <div className="space-y-2">
                  {treatment.map((step, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-forest-100 text-[11px] font-bold text-forest-700">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={step}
                        onChange={(e) => updateListItem(setTreatment, idx, e.target.value)}
                        placeholder={`Step ${idx + 1}`}
                        className="flex-1 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-slate-900 outline-none focus:border-forest-600 focus:bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => removeListItem(setTreatment, idx)}
                        aria-label="Remove step"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setActiveKey(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-forest-600 px-4 py-2 text-xs font-semibold text-white hover:bg-forest-700 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      )}
    </RoleGuard>
  );
}
