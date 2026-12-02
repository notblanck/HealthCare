"use client";
import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { saveDisplaySettings } from "@/app/actions/family";
import { TEXT_SIZES, type TextSize, type VoiceRate } from "@/lib/display";

const SIZES: { id: TextSize; label: string; sample: string }[] = [
  { id: "normal", label: "Normal", sample: "text-[1rem]" },
  { id: "large", label: "Large", sample: "text-[1.15rem]" },
  { id: "larger", label: "Larger", sample: "text-[1.3rem]" },
];

/** Applies the new size at once; the cookie keeps it for the next page load. */
function applyTextSize(size: TextSize) {
  document.documentElement.style.fontSize = TEXT_SIZES[size];
}

/** Text size and read-aloud speed for this phone (PRD §3.2 Family). */
export function DisplaySettings({ textSize, voiceRate }: { textSize: TextSize; voiceRate: VoiceRate }) {
  const [size, setSize] = useState(textSize);
  const [rate, setRate] = useState(voiceRate);
  const [saved, setSaved] = useState(false);
  const [, start] = useTransition();
  function save(next: { textSize: TextSize; voiceRate: VoiceRate }) {
    setSize(next.textSize);
    setRate(next.voiceRate);
    applyTextSize(next.textSize);
    setSaved(false);
    start(async () => {
      await saveDisplaySettings(next);
      setSaved(true);
    });
  }
  return (
    <section className="panel space-y-4 p-4" aria-labelledby="display-h">
      <h2 id="display-h" className="text-[1.125rem] font-semibold">
        Text and voice
      </h2>
      <fieldset>
        <legend className="label">Text size</legend>
        <div className="grid grid-cols-3 gap-2">
          {SIZES.map((s) => (
            <button key={s.id} type="button" aria-pressed={size === s.id} onClick={() => save({ textSize: s.id, voiceRate: rate })} className={`btn ${size === s.id ? "btn-primary" : "btn-secondary"} ${s.sample}`}>
              {s.label}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="label">Read-aloud speed</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["normal", "slow"] as VoiceRate[]).map((r) => (
            <button key={r} type="button" aria-pressed={rate === r} onClick={() => save({ textSize: size, voiceRate: r })} className={`btn ${rate === r ? "btn-primary" : "btn-secondary"}`}>
              {r === "normal" ? "Normal" : "Slow"}
            </button>
          ))}
        </div>
      </fieldset>
      {saved && (
        <p role="status" className="flex items-center gap-2 font-medium text-pos">
          <Check className="size-5" aria-hidden /> Saved on this phone ✓
        </p>
      )}
    </section>
  );
}
