import { Baby, HeartPulse, PersonStanding, User } from "lucide-react";

export type Persona = "elder" | "pregnant" | "child" | "other";

const P: Record<Persona, { label: string; cls: string; icon: typeof User }> = {
  elder: { label: "Elder 60+", cls: "badge-elder", icon: PersonStanding },
  pregnant: { label: "Pregnancy", cls: "badge-pregnant", icon: HeartPulse },
  child: { label: "Child", cls: "badge-child", icon: Baby },
  other: { label: "Adult", cls: "badge-neutral", icon: User },
};

/** Persona colour always comes with its word and an icon (PRD §3.4: never colour alone). */
export function PersonaBadge({ persona }: { persona: Persona | null }) {
  const p = P[persona ?? "other"];
  const Icon = p.icon;
  return (
    <span className={`badge ${p.cls}`}>
      <Icon className="size-3.5" aria-hidden /> {p.label}
    </span>
  );
}

export const personaLabel = (p: Persona | null) => P[p ?? "other"].label;
