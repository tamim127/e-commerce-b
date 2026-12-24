/** Bangla voice search (Features v2 #6) on the Web Speech API. Chrome/Edge/Safari expose it, Firefox does not. */
export const VOICE_SEARCH_LANG = "bn-BD";

/** The subset of SpeechRecognition the search bar uses (lib.dom has no SpeechRecognition type yet). */
export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}

export type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function getSpeechRecognition(win: unknown): SpeechRecognitionCtor | null {
  if (!win || typeof win !== "object") return null;
  const w = win as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return typeof ctor === "function" ? (ctor as SpeechRecognitionCtor) : null;
}

export type VoiceErrorKind = "denied" | "no-speech" | "no-mic" | "network" | "language" | "aborted" | "unknown";

export function voiceErrorKind(code: string): VoiceErrorKind {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "denied";
    case "no-speech":
      return "no-speech";
    case "audio-capture":
      return "no-mic";
    case "network":
      return "network";
    case "language-not-supported":
      return "language";
    case "aborted":
      return "aborted";
    default:
      return "unknown";
  }
}

export const VOICE_ERROR_MESSAGES: Record<Exclude<VoiceErrorKind, "aborted">, string> = {
  denied: "মাইক্রোফোনের অনুমতি দেওয়া হয়নি। ব্রাউজারের ঠিকানা-বারের পাশের লক আইকন থেকে অনুমতি দিন।",
  "no-speech": "কিছু শোনা যায়নি। মাইক্রোফোন চেপে আবার বলুন।",
  "no-mic": "কোনো মাইক্রোফোন পাওয়া যায়নি।",
  network: "ইন্টারনেট সংযোগে সমস্যা, ভয়েস সার্চ চালানো যায়নি।",
  language: "এই ব্রাউজারে বাংলা ভয়েস সার্চ সমর্থিত নয়। টাইপ করে খুঁজুন।",
  unknown: "ভয়েস সার্চ চালানো যায়নি। আবার চেষ্টা করুন।",
};

/** Trim the sentence-ending marks recognisers add ("।", ".", "?") and collapse spaces. */
export function cleanTranscript(text: string): string {
  return text.replace(/\s+/g, " ").replace(/[।.?!,]+$/u, "").trim();
}

/** Joined transcript of all results so far, plus whether the last one is final. */
export function readTranscript(results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>): { text: string; final: boolean } {
  let text = "";
  let final = false;
  for (let i = 0; i < results.length; i += 1) {
    const result = results[i];
    text += result[0]?.transcript ?? "";
    final = result.isFinal;
  }
  return { text: cleanTranscript(text), final };
}
