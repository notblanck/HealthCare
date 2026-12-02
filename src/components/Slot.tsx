import { Sun, Sunrise, Moon } from "lucide-react";
import type { Slot } from "@/lib/schedule";

const STYLE: Record<Slot, { icon: typeof Sun; cls: string; name: string }> = {
  morning: { icon: Sunrise, cls: "bg-morning-soft text-morning", name: "Morning" },
  afternoon: { icon: Sun, cls: "bg-afternoon-soft text-afternoon", name: "Afternoon" },
  night: { icon: Moon, cls: "bg-night-soft text-night", name: "Night" },
};

export const SLOT_NAME: Record<Slot, string> = { morning: "Morning", afternoon: "Afternoon", night: "Night" };

export function SlotIcon({ slot, className = "size-9" }: { slot: Slot; className?: string }) {
  const s = STYLE[slot];
  const Icon = s.icon;
  return (
    <span className={`grid shrink-0 place-items-center rounded-xl ${s.cls} ${className}`} aria-hidden>
      <Icon className="size-[55%]" strokeWidth={2} />
    </span>
  );
}

/** Three dots for 1-0-1: filled where a dose is due. */
export function PatternDots({ morning, afternoon, night }: { morning: number; afternoon: number; night: number }) {
  const v: [Slot, number][] = [
    ["morning", morning],
    ["afternoon", afternoon],
    ["night", night],
  ];
  return (
    <span className="inline-flex items-center gap-1" aria-hidden>
      {v.map(([s, q]) => (
        <span
          key={s}
          className={`size-2.5 rounded-full ${q > 0 ? (s === "morning" ? "bg-morning" : s === "afternoon" ? "bg-afternoon" : "bg-night") : "bg-ink/10"}`}
        />
      ))}
    </span>
  );
}
