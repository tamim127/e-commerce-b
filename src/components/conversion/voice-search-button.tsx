"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Mic, MicOff, X } from "lucide-react";
import { useLocale } from "@/lib/i18n/use-locale";
import { cn } from "@/lib/utils";
import {
  getSpeechRecognition,
  readTranscript,
  VOICE_ERROR_MESSAGES,
  VOICE_SEARCH_LANG,
  voiceErrorKind,
  type SpeechRecognitionLike,
} from "@/lib/conversion/voice-search";

const noopSubscribe = () => () => {};
const useVoiceSupported = () =>
  useSyncExternalStore(noopSubscribe, () => getSpeechRecognition(window) !== null, () => false);

/** English wording of the recogniser errors; the Bengali text comes from lib/conversion/voice-search. */
const VOICE_ERROR_EN: Record<keyof typeof VOICE_ERROR_MESSAGES, string> = {
  denied: "Microphone permission was not given. Allow it from the lock icon next to the address bar.",
  "no-speech": "Nothing was heard. Tap the mic and speak again.",
  "no-mic": "No microphone was found.",
  network: "Connection problem, voice search could not run.",
  language: "Bangla voice search is not supported in this browser. Type to search.",
  unknown: "Voice search could not run. Please try again.",
};

type Status =
  | { kind: "idle" }
  | { kind: "listening"; heard: string }
  | { kind: "error"; message: keyof typeof VOICE_ERROR_MESSAGES };

/**
 * Bangla voice search (Features v2 #6). Renders nothing where the Web Speech API is missing (Firefox, older
 * browsers) and on the server. Interim words fill the search box; the final result runs the search.
 */
export function VoiceSearchButton({ onInterim, onFinal }: { onInterim: (text: string) => void; onFinal: (text: string) => void }) {
  const supported = useVoiceSupported();
  const { pick } = useLocale();
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const recognition = useRef<SpeechRecognitionLike | null>(null);
  const finished = useRef(false);
  const callbacks = useRef({ onInterim, onFinal });
  useEffect(() => {
    callbacks.current = { onInterim, onFinal };
  });

  const listening = status.kind === "listening";

  // Escape stops listening; any unmount aborts the microphone.
  useEffect(() => {
    if (!listening) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") recognition.current?.abort();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [listening]);
  useEffect(() => () => recognition.current?.abort(), []);

  // Errors fade after a while; the next tap clears them too.
  useEffect(() => {
    if (status.kind !== "error") return;
    const timer = window.setTimeout(() => setStatus({ kind: "idle" }), 7000);
    return () => window.clearTimeout(timer);
  }, [status]);

  if (!supported) return null;

  function start() {
    const Ctor = getSpeechRecognition(window);
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = VOICE_SEARCH_LANG;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    finished.current = false;
    rec.onresult = (event) => {
      const { text, final } = readTranscript(event.results);
      if (!text) return;
      if (final) {
        finished.current = true;
        setStatus({ kind: "idle" });
        callbacks.current.onFinal(text);
      } else {
        setStatus({ kind: "listening", heard: text });
        callbacks.current.onInterim(text);
      }
    };
    rec.onerror = (event) => {
      const kind = voiceErrorKind(event.error);
      finished.current = true;
      setStatus(kind === "aborted" ? { kind: "idle" } : { kind: "error", message: kind });
    };
    rec.onend = () => {
      recognition.current = null;
      if (!finished.current) setStatus({ kind: "error", message: "no-speech" });
    };
    recognition.current = rec;
    setStatus({ kind: "listening", heard: "" });
    try {
      rec.start();
    } catch {
      recognition.current = null;
      setStatus({ kind: "error", message: "unknown" });
    }
  }

  function toggle() {
    if (listening) {
      // A deliberate stop is not an error; a final result may still arrive and run the search.
      finished.current = true;
      setStatus({ kind: "idle" });
      recognition.current?.stop();
      return;
    }
    start();
  }

  return (
    <>
      <button
        type="button"
        data-testid="voice-search"
        onClick={toggle}
        aria-pressed={listening}
        aria-label={listening ? pick("ভয়েস সার্চ বন্ধ করুন", "Stop voice search") : pick("বাংলায় বলে খুঁজুন", "Voice search (Bangla)")}
        title={listening ? pick("শোনা বন্ধ করুন", "Stop listening") : pick("বাংলায় বলে খুঁজুন", "Voice search (Bangla)")}
        className={cn(
          "relative mr-1 flex size-9 shrink-0 items-center justify-center rounded-full transition active:scale-95",
          listening ? "bg-promo-600 text-white" : status.kind === "error" ? "text-danger hover:bg-ink-100" : "text-ink-500 hover:bg-brand-50 hover:text-brand-700",
        )}
      >
        {listening ? <span className="absolute inset-0 rounded-full bg-promo-500/40 motion-safe:animate-ping" aria-hidden /> : null}
        {status.kind === "error" ? <MicOff className="relative size-[18px]" aria-hidden /> : <Mic className="relative size-[18px]" aria-hidden />}
      </button>
      {status.kind !== "idle" ? (
        <div
          role={status.kind === "error" ? "alert" : "status"}
          className={cn(
            "absolute top-full right-0 z-[60] mt-2 flex w-full max-w-sm items-start gap-3 rounded-2xl p-3 text-sm shadow-float sm:w-auto sm:min-w-72",
            status.kind === "error" ? "bg-white text-ink-800 ring-1 ring-danger/30" : "bg-ink-900 text-white",
          )}
        >
          {status.kind === "listening" ? (
            <>
              <span className="mt-1 flex h-4 items-end gap-0.5" aria-hidden>
                {[0, 1, 2, 3].map((bar) => (
                  <span
                    key={bar}
                    className="w-1 rounded-full bg-promo-400 motion-safe:animate-[kb-voice_900ms_ease-in-out_infinite]"
                    style={{ height: `${[60, 100, 40, 80][bar]}%`, animationDelay: `${bar * 120}ms` }}
                  />
                ))}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{pick("শুনছি… বাংলায় পণ্যের নাম বলুন", "Listening… say the product name in Bangla")}</span>
                {status.heard ? <span className="mt-0.5 block truncate text-ink-200">“{status.heard}”</span> : <span className="mt-0.5 block text-xs text-ink-300">{pick("থামাতে Esc চাপুন বা আবার মাইকে চাপুন", "Press Esc or tap the mic again to stop")}</span>}
              </span>
              <style>{`@keyframes kb-voice{0%,100%{transform:scaleY(.45)}50%{transform:scaleY(1)}}`}</style>
            </>
          ) : (
            <>
              <MicOff className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
              <span className="min-w-0 flex-1">{pick(VOICE_ERROR_MESSAGES[status.message], VOICE_ERROR_EN[status.message])}</span>
              <button type="button" onClick={() => setStatus({ kind: "idle" })} aria-label={pick("বার্তা বন্ধ করুন", "Dismiss message")} className="-m-1 flex size-7 items-center justify-center rounded-full text-ink-500 hover:bg-ink-100">
                <X className="size-4" aria-hidden />
              </button>
            </>
          )}
        </div>
      ) : null}
    </>
  );
}
