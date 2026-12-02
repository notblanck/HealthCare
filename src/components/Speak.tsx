"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Square, Volume2 } from "lucide-react";
import { VOICE_RATE } from "@/lib/display";

const noop = () => () => {};

/**
 * Reads the main content aloud with the phone's own text-to-speech
 * (Web Speech API, English voice). No audio leaves the phone.
 */
export function Speak({ text, label = "Read aloud" }: { text: string; label?: string }) {
  // null while rendering on the server; true / false once on the phone
  const supported = useSyncExternalStore(
    noop,
    () => "speechSynthesis" in window,
    () => null,
  );
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    return () => {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  if (supported === false) {
    return <p className="text-[0.8125rem] text-muted">Read-aloud is not available on this phone.</p>;
  }

  function toggle() {
    const s = window.speechSynthesis;
    if (speaking) {
      s.cancel();
      setSpeaking(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-IN";
    u.rate = /(?:^|; )scripd_voice=slow/.test(document.cookie) ? VOICE_RATE.slow : VOICE_RATE.normal;
    const voice = s.getVoices().find((v) => v.lang === "en-IN") ?? s.getVoices().find((v) => v.lang.startsWith("en"));
    if (voice) u.voice = voice;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    s.cancel();
    s.speak(u);
    setSpeaking(true);
  }

  return (
    <button type="button" onClick={toggle} aria-pressed={speaking} className="btn btn-secondary min-w-[56px] gap-2 px-3">
      {speaking ? <Square className="size-5" aria-hidden /> : <Volume2 className="size-5" aria-hidden />}
      <span>{speaking ? "Stop" : label}</span>
    </button>
  );
}
