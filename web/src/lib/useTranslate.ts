"use client";

import { useEffect, useMemo, useState } from "react";
import { getCachedTranslation, translateTexts } from "@/lib/api";
import type { LanguageCode } from "@/lib/i18n";

/**
 * Translates a batch of dynamic strings (DB notes, advisories, notifications, custom advice)
 * into the active language via the cached `/translate` backend endpoint.
 */
export function useTranslatedMap(texts: Array<string | null | undefined>, lang: LanguageCode) {
  const unique = useMemo(
    () => Array.from(new Set(texts.map((t) => (t ?? "").trim()).filter(Boolean))),
    [texts]
  );
  const signature = `${lang}::${unique.join("\u0001")}`;

  const [translations, setTranslations] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!unique.length || lang === "en") {
      setTranslations({});
      return;
    }

    // Seed synchronously from client cache first
    const initial: Record<string, string> = {};
    let needsFetch = false;
    for (const item of unique) {
      const cached = getCachedTranslation(item, lang);
      if (cached) initial[item] = cached;
      else needsFetch = true;
    }
    setTranslations(initial);

    if (!needsFetch) return;

    let cancelled = false;
    void translateTexts(unique, lang).then((res) => {
      if (!cancelled) {
        setTranslations((prev) => ({ ...prev, ...res }));
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return (text: string | null | undefined): string => {
    const cleaned = (text ?? "").trim();
    if (!cleaned || lang === "en") return text ?? "";
    return translations[cleaned] ?? getCachedTranslation(cleaned, lang) ?? text ?? "";
  };
}
