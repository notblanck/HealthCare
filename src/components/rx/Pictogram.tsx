import { Moon, Sun, Sunrise, UtensilsCrossed } from "lucide-react";

type Food = "before" | "after" | "with" | "empty" | "any";

const FOOD: Record<Food, string | null> = { before: "Before food", after: "After food", with: "With food", empty: "Empty stomach", any: null };
const frac = (n: number) => (n === 0.5 ? "½" : String(n));

/**
 * Dose pictogram: three slots (morning / noon / night) with the number of
 * doses in each, plus food timing. Every symbol has its word next to it, and
 * the whole thing has a spoken label (PRD §3.4: icons always labelled).
 */
export function Pictogram({ morning, noon, night, sos, food, unit = "dose" }: { morning: number; noon: number; night: number; sos: boolean; food: Food; unit?: string }) {
  const slots = [
    { key: "Morning", n: morning, Icon: Sunrise, on: "bg-morning-soft text-morning" },
    { key: "Noon", n: noon, Icon: Sun, on: "bg-afternoon-soft text-afternoon" },
    { key: "Night", n: night, Icon: Moon, on: "bg-night-soft text-night" },
  ];
  const said = [
    ...slots.filter((s) => s.n > 0).map((s) => `${frac(s.n)} ${unit}${s.n > 1 ? "s" : ""} in the ${s.key.toLowerCase()}`),
    sos ? "only when needed" : null,
    FOOD[food]?.toLowerCase() ?? null,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <div role="img" aria-label={said || "Timing not written"} className="space-y-2">
      <div className="grid grid-cols-3 gap-1.5">
        {slots.map(({ key, n, Icon, on }) => (
          <div key={key} className={`flex flex-col items-center rounded-xl px-1 py-2 ${n > 0 ? on : "bg-ink/[0.04] text-faint"}`}>
            <Icon className="size-5" aria-hidden />
            <span className="mt-0.5 text-[0.75rem] font-semibold">{key}</span>
            <span className="num text-[1.125rem] font-bold leading-tight">{n > 0 ? frac(n) : "–"}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {sos && <span className="badge badge-warn">Only when needed</span>}
        {FOOD[food] && (
          <span className="badge badge-neutral">
            <UtensilsCrossed className="size-3.5" aria-hidden /> {FOOD[food]}
          </span>
        )}
      </div>
    </div>
  );
}
