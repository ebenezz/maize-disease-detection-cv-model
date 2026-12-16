"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, CheckCircle2, Edit3, ImageOff, Stethoscope, ZoomIn } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { ImageLightbox } from "@/components/ImageLightbox";
import { RoleGuard } from "@/components/RoleGuard";
import { fetchReviewQueue, submitReviewAction } from "@/lib/api";
import type { ScanLog } from "@/lib/types";

const CLASSES = ["Healthy", "Common Rust", "Gray Leaf Spot", "Northern Leaf Blight"];

export default function AgronomistPage() {
  const { showToast } = useAppContext();
  const [statusFilter, setStatusFilter] = useState("pending_review");
  const [items, setItems] = useState<ScanLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLabel, setSelectedLabel] = useState<Record<number, string>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ src: string; caption: string } | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await fetchReviewQueue(statusFilter);
      setItems(rows);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleReview = async (log: ScanLog, action: "verified" | "overridden") => {
    setFeedback(null);
    const chosenLabel = selectedLabel[log.id] ?? log.disease;
    try {
      await submitReviewAction(log.id, {
        action,
        verified_label: action === "overridden" ? chosenLabel : log.disease,
        review_notes: reviewNotes[log.id] ?? "",
      });
      const msg =
        action === "verified"
          ? `Scan #${log.id} verified as ${log.disease}.`
          : `Scan #${log.id} overridden to ${chosenLabel}.`;
      setFeedback(msg);
      showToast(msg, "success");
      await loadQueue();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to submit review", "error");
    }
  };

  return (
    <RoleGuard allowedRoles={["agronomist", "super_admin"]}>
      <div className="space-y-5 pb-20 md:pb-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Stethoscope className="h-5 w-5 text-forest-600" />
              <div>
                <h2 className="text-lg font-bold text-slate-900">Agronomist Review Queue</h2>
                <p className="text-sm text-slate-600">
                  Verify uncertain scans (&lt; 65% confidence) or override labels for model retraining.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { key: "pending_review", label: "Pending Review" },
                { key: "verified", label: "Verified" },
                { key: "overridden", label: "Overridden" },
                { key: "all", label: "All Scans" },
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

          {feedback && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              <CheckCircle2 className="h-4 w-4" />
              {feedback}
            </div>
          )}
        </section>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading review queue...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No scans match the selected filter.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((log) => (
              <article
                key={log.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                        Scan #{log.id} · {log.farmer_name}
                      </span>
                      <h3 className="text-base font-bold text-slate-900">
                        AI Prediction: {log.disease} ({log.confidence_pct}%)
                      </h3>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        log.review_status === "pending_review"
                          ? "bg-amber-100 text-amber-800"
                          : log.review_status === "overridden"
                          ? "bg-amber-100 text-amber-900"
                          : "bg-forest-100 text-forest-700"
                      }`}
                    >
                      {log.review_status.replace("_", " ")}
                    </span>
                  </div>

                  {log.image_data_url ? (
                    <div
                      onClick={() =>
                        setLightbox({
                          src: log.image_data_url!,
                          caption: `Scan #${log.id} · ${log.farmer_name} (${log.disease} ${log.confidence_pct}%)`,
                        })
                      }
                      className="group relative mt-3 cursor-pointer overflow-hidden rounded-xl border border-slate-200"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={log.image_data_url}
                        alt={`Leaf scan ${log.id}`}
                        className="h-44 w-full object-cover transition group-hover:scale-[1.02]"
                      />
                      <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2.5 py-1 text-[11px] font-medium text-white">
                        <ZoomIn className="h-3 w-3" /> Zoom
                      </span>
                    </div>
                  ) : (
                    <div className="mt-3 flex h-24 items-center justify-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-400">
                      <ImageOff className="h-4 w-4" /> No image thumbnail attached
                    </div>
                  )}

                  <div className="mt-3 space-y-1 text-xs text-slate-600">
                    <div>
                      <strong>Location:</strong> {log.lat.toFixed(4)}, {log.lng.toFixed(4)}
                    </div>
                    <div>
                      <strong>Captured:</strong> {new Date(log.timestamp).toLocaleString()}
                    </div>
                    {log.notes && (
                      <div>
                        <strong>Farmer notes:</strong> {log.notes}
                      </div>
                    )}
                    {log.verified_label && (
                      <div className="text-forest-700">
                        <strong>Verified label:</strong> {log.verified_label} (by {log.reviewed_by})
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap gap-2">
                    <select
                      aria-label={`Correct label for scan ${log.id}`}
                      value={selectedLabel[log.id] ?? log.verified_label ?? log.disease}
                      onChange={(e) =>
                        setSelectedLabel((prev) => ({ ...prev, [log.id]: e.target.value }))
                      }
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    >
                      {CLASSES.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Agronomist notes..."
                      value={reviewNotes[log.id] ?? log.review_notes ?? ""}
                      onChange={(e) =>
                        setReviewNotes((prev) => ({ ...prev, [log.id]: e.target.value }))
                      }
                      className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                    />
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleReview(log, "verified")}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-forest-600 px-3 py-2 text-xs font-semibold text-white hover:bg-forest-700"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Confirm AI Label
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReview(log, "overridden")}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white hover:bg-amber-700"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Override Label
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
      <ImageLightbox
        src={lightbox?.src ?? null}
        caption={lightbox?.caption}
        onClose={() => setLightbox(null)}
      />
    </RoleGuard>
  );
}
