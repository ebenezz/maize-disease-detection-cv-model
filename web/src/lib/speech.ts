import { API_BASE } from "./api";
import type { LanguageCode } from "./i18n";
import type { AdviceEntry, PredictionResult } from "./types";

const LANG_BCP47: Record<LanguageCode, string> = {
  en: "en-US",
  am: "am-ET",
  om: "om-ET",
};

const SPOKEN_LABELS: Record<
  LanguageCode,
  {
    diagnosis: string;
    confidence: string;
    percent: string;
    symptoms: string;
    actions: string;
    riskLevel: string;
  }
> = {
  en: {
    diagnosis: "Diagnosis",
    confidence: "Confidence",
    percent: "percent",
    symptoms: "Key symptoms",
    actions: "Recommended actions",
    riskLevel: "Risk level",
  },
  am: {
    diagnosis: "ምርመራ",
    confidence: "እርግጠኝነት",
    percent: "በመቶ",
    symptoms: "ዋና ምልክቶች",
    actions: "የሚመከር እርምጃ",
    riskLevel: "የስጋት ደረጃ",
  },
  om: {
    diagnosis: "Qorannoo",
    confidence: "Mirkaneeffannaa",
    percent: "dhibbeentaa",
    symptoms: "Mallattoolee ijoo",
    actions: "Tarkaanfii gorfamu",
    riskLevel: "Sadarkaa balaa",
  },
};

let activeAudio: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;

export function isSpeechSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    ("speechSynthesis" in window || typeof Audio !== "undefined")
  );
}

export function stopSpeaking(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.src = "";
    activeAudio = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
}

const AVOID_VOICES = new Set([
  "albert",
  "bad news",
  "bahh",
  "bells",
  "boing",
  "bubbles",
  "cellos",
  "deranged",
  "good news",
  "hysterical",
  "jester",
  "organ",
  "pipe organ",
  "superstar",
  "trinoids",
  "whisper",
  "wobble",
  "zarvox",
]);

const PREFERRED_EN_VOICES = ["google us english", "samantha", "daniel", "karen", "alex"];

function pickVoice(lang: LanguageCode): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const target = LANG_BCP47[lang].toLowerCase();
  const short = lang.toLowerCase();

  const matching = voices.filter((v) => {
    const vLang = v.lang.toLowerCase();
    const vName = v.name.toLowerCase();
    if (AVOID_VOICES.has(vName)) return false;
    return vLang === target || vLang.startsWith(`${short}-`) || vLang.startsWith(short);
  });

  if (!matching.length) return null;

  if (lang === "en") {
    for (const preferred of PREFERRED_EN_VOICES) {
      const hit = matching.find((v) => v.name.toLowerCase().includes(preferred));
      if (hit) return hit;
    }
  }

  return matching.find((v) => v.lang.toLowerCase() === target) ?? matching[0];
}

function speakWithBrowserSynthesis(
  text: string,
  lang: LanguageCode,
  callbacks?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (reason: string) => void;
  }
): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    callbacks?.onError?.("Read-aloud is not supported in this browser.");
    return false;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = LANG_BCP47[lang];
  utterance.rate = 0.95;
  utterance.pitch = 1;

  const matchingVoice = pickVoice(lang);
  if (matchingVoice) {
    utterance.voice = matchingVoice;
  }

  utterance.onstart = () => callbacks?.onStart?.();
  utterance.onend = () => callbacks?.onEnd?.();
  utterance.onerror = () => callbacks?.onEnd?.();

  window.speechSynthesis.speak(utterance);
  return true;
}

export function speakText(
  text: string,
  lang: LanguageCode,
  callbacks?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (reason: string) => void;
  }
): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;

  stopSpeaking();

  // Always prefer backend Google TTS when online for natural, consistent voice
  if (typeof navigator !== "undefined" && navigator.onLine) {
    callbacks?.onStart?.();
    void fetch(`${API_BASE}/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: trimmed, lang }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("TTS unavailable");
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        activeAudioUrl = url;
        const audio = new Audio(url);
        activeAudio = audio;
        audio.onended = () => {
          stopSpeaking();
          callbacks?.onEnd?.();
        };
        audio.onerror = () => {
          stopSpeaking();
          callbacks?.onEnd?.();
        };
        await audio.play();
      })
      .catch(() => {
        // Fallback to browser synthesis if TTS endpoint is unavailable
        speakWithBrowserSynthesis(trimmed, lang, callbacks);
      });
    return true;
  }

  return speakWithBrowserSynthesis(trimmed, lang, callbacks);
}

export function buildDiagnosisSpeechScript(
  prediction: PredictionResult,
  advice: AdviceEntry | null,
  uncertainWarning: string,
  lang: LanguageCode = "en"
): string {
  if (prediction.is_valid_leaf === false) {
    return prediction.rejection_reason ?? uncertainWarning;
  }
  const labels = SPOKEN_LABELS[lang];
  const parts: string[] = [];
  const condition = advice?.display_name ?? prediction.label;

  parts.push(
    `${labels.diagnosis}: ${condition}. ${labels.confidence}: ${prediction.confidence_pct} ${labels.percent}.`
  );

  if (prediction.is_uncertain) {
    parts.push(uncertainWarning);
  }
  if (advice?.summary) {
    parts.push(advice.summary);
  }
  if (advice?.symptoms?.length) {
    parts.push(`${labels.symptoms}: ${advice.symptoms.join(". ")}.`);
  }
  if (advice?.treatment?.length) {
    parts.push(`${labels.actions}: ${advice.treatment.join(". ")}.`);
  }
  return parts.join(" ");
}

export function buildGuideSpeechScript(
  displayName: string,
  severity: string,
  summary: string,
  symptoms: string[],
  treatment: string[],
  lang: LanguageCode = "en"
): string {
  const labels = SPOKEN_LABELS[lang];
  const parts: string[] = [
    `${displayName}. ${labels.riskLevel}: ${severity}.`,
    summary,
  ];
  if (symptoms.length) parts.push(`${labels.symptoms}: ${symptoms.join(". ")}.`);
  if (treatment.length) parts.push(`${labels.actions}: ${treatment.join(". ")}.`);
  return parts.join(" ");
}
