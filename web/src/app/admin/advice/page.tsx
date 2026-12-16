"use client";

import { useCallback, useEffect, useState } from "react";
import { BookOpen, Save } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { RoleGuard } from "@/components/RoleGuard";
import { fetchAdviceMap, updateAdviceEntry } from "@/lib/api";
import type { AdviceEntry, Severity } from "@/lib/types";

export default function AdminAdvicePage() {
  const { showToast } = useAppContext();
  const [adviceMap, setAdviceMap] = useState<Record<string, AdviceEntry>>({});
  const [selectedDisease, setSelectedDisease] = useState("Healthy");
  const [adviceForm, setAdviceForm] = useState({
    display_name: "",
    severity: "none" as Severity,
    summary: "",
    symptomsText: "",
    treatmentText: "",
  });

  const loadAdvice = useCallback(async () => {
    try {
      setAdviceMap(await fetchAdviceMap());
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load advice", "error");
    }
  }, [showToast]);

  useEffect(() => {
    void loadAdvice();
  }, [loadAdvice]);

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
    try {
      await updateAdviceEntry(selectedDisease, {
        display_name: adviceForm.display_name,
        severity: adviceForm.severity,
        summary: adviceForm.summary,
        symptoms: adviceForm.symptomsText.split("\n").map((s) => s.trim()).filter(Boolean),
        treatment: adviceForm.treatmentText.split("\n").map((s) => s.trim()).filter(Boolean),
      });
      showToast(`Updated advice for ${selectedDisease}.`, "success");
      await loadAdvice();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to save advice", "error");
    }
  };

  return (
    <RoleGuard allowedRoles={["super_admin"]}>
      <section className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-forest-600" />
          <div>
            <h2 className="text-base font-bold text-slate-900">Treatment Advice Manager</h2>
            <p className="text-xs text-slate-500">
              Edit symptoms and recommended treatment steps shown to farmers after diagnosis.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveAdvice} className="mt-5 space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-semibold text-slate-600">
              Disease Class
              <select
                value={selectedDisease}
                onChange={(e) => setSelectedDisease(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
              >
                {Object.keys(adviceMap).map((key) => (
                  <option key={key} value={key}>
                    {key}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-semibold text-slate-600">
              Display Name
              <input
                type="text"
                required
                value={adviceForm.display_name}
                onChange={(e) => setAdviceForm((prev) => ({ ...prev, display_name: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800"
              />
            </label>

            <label className="text-xs font-semibold text-slate-600">
              Severity
              <select
                value={adviceForm.severity}
                onChange={(e) => setAdviceForm((prev) => ({ ...prev, severity: e.target.value as Severity }))}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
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
              required
              value={adviceForm.summary}
              onChange={(e) => setAdviceForm((prev) => ({ ...prev, summary: e.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-600">
              Symptoms (one per line)
              <textarea
                rows={5}
                value={adviceForm.symptomsText}
                onChange={(e) => setAdviceForm((prev) => ({ ...prev, symptomsText: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800"
              />
            </label>

            <label className="block text-xs font-semibold text-slate-600">
              Treatment Steps (one per line)
              <textarea
                rows={5}
                value={adviceForm.treatmentText}
                onChange={(e) => setAdviceForm((prev) => ({ ...prev, treatmentText: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800"
              />
            </label>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-forest-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-forest-700"
          >
            <Save className="h-4 w-4" />
            Save Treatment Advice
          </button>
        </form>
      </section>
    </RoleGuard>
  );
}
