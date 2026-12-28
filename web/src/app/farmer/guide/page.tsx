"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Camera, Search, Volume2, VolumeX } from "lucide-react";
import { useAppContext } from "@/components/AppProvider";
import { RoleGuard } from "@/components/RoleGuard";
import { fetchAdviceMap } from "@/lib/api";
import { DISEASE_TRANSLATIONS } from "@/lib/i18n";
import { buildGuideSpeechScript, speakText, stopSpeaking } from "@/lib/speech";
import { useTranslatedMap } from "@/lib/useTranslate";
import type { AdviceEntry } from "@/lib/types";

export default function FarmerDiseaseGuidePage() {
  const { lang, t, showToast } = useAppContext();
  const [adviceMap, setAdviceMap] = useState<Record<string, AdviceEntry>>({});
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  useEffect(() => {
    void fetchAdviceMap()
      .then((data) => setAdviceMap(data))
      .catch((err) => showToast(err instanceof Error ? err.message : "Failed to load guide", "error"))
      .finally(() => setLoading(false));
  }, [showToast]);

  const customAdviceStrings = Object.entries(adviceMap).flatMap(([key, entry]) =>
    DISEASE_TRANSLATIONS[lang]?.[key]
      ? []
      : [entry.display_name, entry.summary, ...entry.symptoms, ...entry.treatment]
  );
  const trDynamic = useTranslatedMap(customAdviceStrings, lang);

  const entries = Object.entries(adviceMap).filter(([key, entry]) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return (
      key.toLowerCase().includes(q) ||
      entry.display_name.toLowerCase().includes(q) ||
      entry.summary.toLowerCase().includes(q) ||
      entry.symptoms.some((s) => s.toLowerCase().includes(q)) ||
      entry.treatment.some((t) => t.toLowerCase().includes(q))
    );
  });

  return (
    <RoleGuard allowedRoles={["farmer"]}>
      <div className="space-y-5">
        <section className="glass-card rounded-3xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-forest-600" />
              <div>
                <h2 className="text-base font-bold text-slate-900">{t("guideTitle")}</h2>
                <p className="text-xs text-slate-500">{t("guideSubtitle")}</p>
              </div>
            </div>

            <Link
              href="/farmer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-forest-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-forest-700"
            >
              <Camera className="h-4 w-4" />
              {t("newLeafScan")}
            </Link>
          </div>

          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search diseases, symptoms, or treatments..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-forest-600"
            />
          </div>
        </section>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading disease guide...
          </div>
        ) : entries.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No conditions match &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {entries.map(([key, entry]) => {
              const localized = DISEASE_TRANSLATIONS[lang]?.[key];
              const displayName = localized?.display_name ?? trDynamic(entry.display_name);
              const summaryText = localized?.summary ?? trDynamic(entry.summary);
              const symptomsList = localized?.symptoms ?? entry.symptoms.map((s) => trDynamic(s));
              const treatmentList = localized?.treatment ?? entry.treatment.map((s) => trDynamic(s));
              return (
                <article key={key} className="glass-card flex flex-col justify-between rounded-3xl p-6">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-lg font-bold text-forest-700">{displayName}</h3>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (speakingKey === key) {
                              stopSpeaking();
                              setSpeakingKey(null);
                              return;
                            }
                            const script = buildGuideSpeechScript(
                              displayName,
                              entry.severity,
                              summaryText,
                              symptomsList,
                              treatmentList,
                              lang
                            );
                            speakText(script, lang, {
                              onStart: () => setSpeakingKey(key),
                              onEnd: () => setSpeakingKey((curr) => (curr === key ? null : curr)),
                              onError: (msg) => {
                                setSpeakingKey(null);
                                showToast(msg, "error");
                              },
                            });
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                            speakingKey === key
                              ? "bg-forest-600 text-white shadow-sm"
                              : "border border-slate-200 bg-white text-slate-700 hover:bg-forest-50 hover:text-forest-700"
                          }`}
                        >
                          {speakingKey === key ? (
                            <VolumeX className="h-3.5 w-3.5 animate-pulse" />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5 text-forest-600" />
                          )}
                          {speakingKey === key ? t("stopReading") : t("readAloud")}
                        </button>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                            entry.severity === "high"
                              ? "bg-rose-100 text-rose-700"
                              : entry.severity === "moderate"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-forest-100 text-forest-700"
                          }`}
                        >
                          {entry.severity}
                        </span>
                      </div>
                    </div>

                    <p className="mt-2 text-sm text-slate-600">{summaryText}</p>

                    <div className="mt-4 space-y-3">
                      <div className="rounded-xl bg-slate-50 p-3">
                        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                          {t("symptoms")}
                        </h4>
                        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-700">
                          {symptomsList.map((sym) => (
                            <li key={sym}>{sym}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="rounded-xl bg-forest-50 p-3">
                        <h4 className="text-xs font-bold uppercase tracking-wide text-forest-700">
                          {t("treatment")}
                        </h4>
                        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-slate-700">
                          {treatmentList.map((step) => (
                            <li key={step}>{step}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </RoleGuard>
  );
}
