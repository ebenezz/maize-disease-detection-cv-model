"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, MessageSquarePlus } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { RoleGuard } from "@/components/RoleGuard";
import { fetchAdminSupport } from "@/lib/api";
import type { SupportMessage } from "@/lib/types";

export default function AdminSupportPage() {
  const { showToast } = useAppContext();
  const [items, setItems] = useState<SupportMessage[]>([]);
  const [kindFilter, setKindFilter] = useState<"all" | "issue" | "feedback">("all");
  const [loading, setLoading] = useState(true);

  const loadSupport = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await fetchAdminSupport());
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to load support messages", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadSupport();
  }, [loadSupport]);

  const filtered = kindFilter === "all" ? items : items.filter((item) => item.kind === kindFilter);

  return (
    <RoleGuard allowedRoles={["super_admin"]}>
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Support &amp; Feedback Inbox</h2>
            <p className="text-xs text-slate-500">
              Issue reports and feedback submitted by Farmers and Agronomists.
            </p>
          </div>

          <div className="flex gap-1.5">
            {(["all", "issue", "feedback"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setKindFilter(tab)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize transition ${
                  kindFilter === tab
                    ? "bg-forest-600 text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {tab === "all" ? "All" : `${tab}s`}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 space-y-3">
          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading inbox...</p>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No reports or feedback yet.</p>
          ) : (
            filtered.map((item) => (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {item.kind === "issue" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-rose-700">
                        <AlertCircle className="h-3 w-3" /> Issue
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-amber-800">
                        <MessageSquarePlus className="h-3 w-3" /> Feedback
                      </span>
                    )}
                    <h3 className="text-sm font-bold text-slate-900">{item.subject}</h3>
                  </div>
                  <span className="text-xs text-slate-500">
                    {item.user_name} · {new Date(item.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-700">{item.message}</p>
              </article>
            ))
          )}
        </div>
      </section>
    </RoleGuard>
  );
}
