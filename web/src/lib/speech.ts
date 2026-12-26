import type { LanguageCode } from "./i18n";
import type { AdviceEntry, PredictionResult } from "./types";

const LANG_BCP47: Record<LanguageCode, string> = {
  en: "en-US",
  am: "am-ET",
  om: "om-ET",
};

export function isSpeechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function stopSpeaking(): void {
  if (!isSpeechSupported()) return;
  window.speechSynthesis.cancel();
}

function pickVoice(lang: LanguageCode): SpeechSynthesisVoice | null {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const target = LANG_BCP47[lang].toLowerCase();
  const short = lang.toLowerCase();

  return (
    voices.find((v) => v.lang.toLowerCase() === target) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(`${short}-`)) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(short)) ??
    voices.find((v) => v.lang.toLowerCase().startsWith("en")) ??
    null
  );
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
  if (!isSpeechSupported()) {
    callbacks?.onError?.("Read-aloud is not supported in this browser.");
    return false;
  }
  const trimmed = text.trim();
  if (!trimmed) return false;

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(trimmed);
  utterance.lang = LANG_BCP47[lang];
  utterance.rate = 0.95;
  utterance.pitch = 1;

  const voice = pickVoice(lang);
  if (voice) utterance.voice = voice;

  utterance.onstart = () => callbacks?.onStart?.();
  utterance.onend = () => callbacks?.onEnd?.();
  utterance.onerror = () => callbacks?.onEnd?.();

  window.speechSynthesis.speak(utterance);
  return true;
}

export function buildDiagnosisSpeechScript(
  prediction: PredictionResult,
  advice: AdviceEntry | null,
  uncertainWarning: string
): string {
  const parts: string[] = [];
  const condition = advice?.display_name ?? prediction.label;

  parts.push(`Diagnosis: ${condition}. Confidence: ${prediction.confidence_pct} percent.`);

  if (prediction.is_uncertain) {
    parts.push(uncertainWarning);
  }
  if (advice?.summary) {
    parts.push(advice.summary);
  }
  if (advice?.symptoms?.length) {
    parts.push(`Key symptoms: ${advice.symptoms.join(". ")}.`);
  }
  if (advice?.treatment?.length) {
    parts.push(`Recommended actions: ${advice.treatment.join(". ")}.`);
  }
  return parts.join(" ");
}

export function buildGuideSpeechScript(
  displayName: string,
  severity: string,
  summary: string,
  symptoms: string[],
  treatment: string[]
): string {
  const parts: string[] = [
    `${displayName}. Risk level: ${severity}.`,
    summary,
  ];
  if (symptoms.length) parts.push(`Key symptoms: ${symptoms.join(". ")}.`);
  if (treatment.length) parts.push(`Recommended treatment: ${treatment.join(". ")}.`);
  return parts.join(" ");
}
