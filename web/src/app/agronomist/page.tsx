"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, Edit3, Eye, ImageOff, MapPin, Megaphone, RotateCcw, Search, Stethoscope, X, ZoomIn } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { ImageLightbox } from "@/components/ImageLightbox";
import { RoleGuard } from "@/components/RoleGuard";
import { fetchReviewQueue, sendFieldAdvisory, submitReviewAction } from "@/lib/api";
import type { ReviewUrgency, ScanLog } from "@/lib/types";

const CLASSES = ["Healthy", "Common Rust", "Gray Leaf Spot", "Northern Leaf Blight"];

export default function AgronomistPage() {
  const { showToast } = useAppContext();
  const [statusFilter, setStatusFilter] = useState("pending_review");
  const [diseaseFilter, setDiseaseFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"lowest_conf" | "newest">("lowest_conf");
  const [searchQuery, setSearchQuery] = useState("");
  const [items, setItems] = useState<ScanLog[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeLog, setActiveLog] = useState<ScanLog | null>(null);
  const [chosenLabel, setChosenLabel] = useState("Healthy");
  const [chosenUrgency, setChosenUrgency] = useState<ReviewUrgency>("monitor");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [advisoryOpen, setAdvisoryOpen] = useState(false);
  const [advisoryTitle, setAdvisoryTitle] = useState("");
  const [advisoryMsg, setAdvisoryMsg] = useState("");
  const [sendingAdvisory, setSendingAdvisory] = useState(false);

  const [lightbox, setLightbox] = useState<{ src: string; caption: string } | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await fetchReviewQueue(statusFilter));
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load review queue", "error");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, showToast]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const openDetails = (log: ScanLog) => {
    setActiveLog(log);
    setChosenLabel(log.verified_label ?? log.disease);
    setChosenUrgency(log.review_urgency ?? "monitor");
    setNotes(log.review_notes ?? "");
  };

  const handleReview = async (action: "verified" | "overridden" | "retake_requested") => {
    if (!activeLog) return;
    setSubmitting(true);
    try {
      await submitReviewAction(activeLog.id, {
        action,
        verified_label: action === "overridden" ? chosenLabel : activeLog.disease,
        review_notes: notes,
        review_urgency: chosenUrgency,
      });
      showToast(
        action === "verified"
          ? `Scan #${activeLog.id} verified as ${activeLog.disease}.`
          : action === "overridden"
            ? `Scan #${activeLog.id} overridden to ${chosenLabel}.`
            : `Requested photo retake for Scan #${activeLog.id}.`,
        action === "retake_requested" ? "info" : "success"
      );
      setActiveLog(null);
      await loadQueue();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to submit review", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendAdvisory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingAdvisory(true);
    try {
      const res = await sendFieldAdvisory(advisoryTitle, advisoryMsg);
      showToast(`Advisory sent to ${res.sent_count} farmer(s).`, "success");
      setAdvisoryOpen(false);
      setAdvisoryTitle("");
      setAdvisoryMsg("");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to send advisory", "error");
    } finally {
      setSendingAdvisory(false);
    }
  };

  const filteredItems = items
    .filter((log) => {
      if (diseaseFilter !== "all" && log.disease !== diseaseFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          log.farmer_name.toLowerCase().includes(q) ||
          (log.plot_name ?? "").toLowerCase().includes(q) ||
          log.notes.toLowerCase().includes(q) ||
          log.disease.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => (sortBy === "lowest_conf" ? a.confidence - b.confidence : b.id - a.id));

  return (
    <RoleGuard allowedRoles={["agronomist"]}>
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest-100 text-forest-700">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Agronomist Review Queue</h2>
              <p className="text-xs text-slate-500">
                Inspect low-confidence scans and verify or override AI predictions ({filteredItems.length} shown).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAdvisoryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
            >
              <Megaphone className="h-3.5 w-3.5" />
              Send Advisory
            </button>
            <Link
              href="/agronomist/map"
              className="inline-flex items-center gap-1.5 rounded-xl bg-forest-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-forest-700"
            >
              <MapPin className="h-3.5 w-3.5" />
              Regional Map &amp; Insights
            </Link>
            <div className="flex flex-wrap gap-1">
              {[
                { key: "pending_review", label: "Pending" },
                { key: "verified", label: "Verified" },
                { key: "overridden", label: "Overridden" },
                { key: "retake_requested", label: "Retake" },
                { key: "all", label: "All" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    statusFilter === tab.key
                      ? "bg-forest-600 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Search, Disease Filter & Sort */}
        <div className="mt-4 flex flex-wrap gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search farmer, plot, notes, or disease..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-forest-600"
            />
          </div>

          <select
            aria-label="Filter by predicted disease"
            value={diseaseFilter}
            onChange={(e) => setDiseaseFilter(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="all">All Predictions</option>
            {CLASSES.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort queue"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "lowest_conf" | "newest")}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="lowest_conf">Lowest Confidence First</option>
            <option value="newest">Newest First</option>
          </select>
        </div>

        {/* Clean Table */}
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <th className="py-3 pr-4">Scan</th>
                <th className="py-3 pr-4">Farmer / Plot</th>
                <th className="py-3 pr-4">AI Prediction</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3 pr-4">Captured</th>
                <th className="py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Loading review queue...
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No scans match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredItems.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        {log.image_data_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={log.image_data_url}
                            alt={`Scan ${log.id}`}
                            className="h-10 w-10 rounded-lg border border-slate-200 object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-slate-400">
                            <ImageOff className="h-4 w-4" />
                          </div>
                        )}
                        <span className="font-semibold text-slate-900">#{log.id}</span>
                      </div>
                    </td>

                    <td className="py-3 pr-4">
                      <div className="font-medium text-slate-900">{log.farmer_name}</div>
                      {log.plot_name && <div className="text-xs text-slate-500">{log.plot_name}</div>}
                    </td>

                    <td className="py-3 pr-4">
                      <div className="font-semibold text-forest-700">
                        {log.verified_label ?? log.disease}
                      </div>
                      <div className="text-xs text-slate-500">{log.confidence_pct}% confidence</div>
                    </td>

                    <td className="py-3 pr-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          log.review_status === "pending_review"
                            ? "bg-amber-100 text-amber-800"
                            : log.review_status === "retake_requested"
                              ? "bg-rose-100 text-rose-700"
                              : log.review_status === "overridden"
                                ? "bg-amber-100 text-amber-900"
                                : "bg-forest-100 text-forest-700"
                        }`}
                      >
                        {log.review_status.replaceAll("_", " ")}
                      </span>
                    </td>

                    <td className="py-3 pr-4 text-xs text-slate-500">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>

                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openDetails(log)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-forest-600 hover:bg-forest-50 hover:text-forest-700"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Review Details Modal */}
      {activeLog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setActiveLog(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Scan #{activeLog.id} · {activeLog.farmer_name}
                </h3>
                <p className="text-xs text-slate-500">
                  AI Prediction: <strong>{activeLog.disease}</strong> ({activeLog.confidence_pct}%)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveLog(null)}
                aria-label="Close review modal"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-6">
              {activeLog.image_data_url ? (
                <div
                  onClick={() =>
                    setLightbox({
                      src: activeLog.image_data_url!,
                      caption: `Scan #${activeLog.id} · ${activeLog.farmer_name}`,
                    })
                  }
                  className="group relative cursor-pointer overflow-hidden rounded-2xl border border-slate-200 bg-slate-50"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeLog.image_data_url}
                    alt={`Leaf scan ${activeLog.id}`}
                    className="max-h-64 w-full object-contain"
                  />
                  <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2.5 py-1 text-[11px] font-medium text-white">
                    <ZoomIn className="h-3 w-3" /> Zoom
                  </span>
                </div>
              ) : (
                <div className="flex h-28 items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-400">
                  <ImageOff className="h-4 w-4" /> No image thumbnail attached
                </div>
              )}

              <div className="grid gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 sm:grid-cols-2">
                <div>
                  <strong>Location:</strong> {activeLog.lat.toFixed(4)}, {activeLog.lng.toFixed(4)}
                </div>
                <div>
                  <strong>Plot:</strong> {activeLog.plot_name || "—"}
                </div>
                <div>
                  <strong>Captured:</strong> {new Date(activeLog.timestamp).toLocaleString()}
                </div>
                <div>
                  <strong>Farmer Notes:</strong> {activeLog.notes || "—"}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-slate-700">
                  Verified / Override Label
                  <select
                    value={chosenLabel}
                    onChange={(e) => setChosenLabel(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {CLASSES.map((cls) => (
                      <option key={cls} value={cls}>
                        {cls}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-xs font-semibold text-slate-700">
                  Reply Urgency
                  <select
                    value={chosenUrgency}
                    onChange={(e) => setChosenUrgency(e.target.value as ReviewUrgency)}
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="monitor">Monitor</option>
                    <option value="action_needed">Action Needed</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </label>
              </div>

              <label className="block text-xs font-semibold text-slate-700">
                Agronomist Notes &amp; Guidance
                <textarea
                  rows={3}
                  placeholder="Write guidance for the farmer..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-forest-600"
                />
              </label>
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-6 py-4">
              <button
                type="button"
                onClick={() => setActiveLog(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleReview("retake_requested")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Request Retake
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleReview("verified")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-forest-600 px-4 py-2 text-xs font-semibold text-white hover:bg-forest-700 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                Confirm AI Label
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleReview("overridden")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Override Label
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Field Advisory Broadcast Modal */}
      {advisoryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setAdvisoryOpen(false)}
        >
          <form
            onSubmit={handleSendAdvisory}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Send Field Advisory</h3>
              <button
                type="button"
                onClick={() => setAdvisoryOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Broadcast an alert to all active farmers&apos; notification bells.
            </p>
            <div className="mt-4 space-y-3">
              <input
                type="text"
                required
                minLength={2}
                placeholder="Advisory title (e.g. Humid week — scout for Gray Leaf Spot)"
                value={advisoryTitle}
                onChange={(e) => setAdvisoryTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-forest-600"
              />
              <textarea
                rows={4}
                required
                minLength={3}
                placeholder="Write clear scouting or preventive instructions..."
                value={advisoryMsg}
                onChange={(e) => setAdvisoryMsg(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-forest-600"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdvisoryOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sendingAdvisory}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                <Megaphone className="h-3.5 w-3.5" />
                {sendingAdvisory ? "Sending..." : "Broadcast Alert"}
              </button>
            </div>
          </form>
        </div>
      )}

      <ImageLightbox
        src={lightbox?.src ?? null}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />
    </RoleGuard>
  );
}
