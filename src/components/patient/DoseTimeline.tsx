"use client";
import { useOptimistic, useTransition } from "react";
import { Check, X, Undo2 } from "lucide-react";
import { logDose } from "@/app/actions/patient";
import { SlotIcon, SLOT_NAME } from "@/components/Slot";
import { clock } from "@/lib/format";
import { isLate, logKey, qtyLabel, type Dose, type Slot } from "@/lib/schedule";

type Status = "taken" | "skipped";

/**
 * Today's doses by time of day. Tapping "Taken" logs it at once (optimistic),
 * so the list works like ticking off a checklist.
 */
type LogInput = { itemId: string; day: string; slot: Slot | "sos"; status: Status | null };

export function DoseTimeline({ doses, initial, today, now, logAction = logDose, title = "Today’s medicines" }: {
  doses: Dose[];
  initial: Record<string, Status>;
  today: string;
  now: string;
  logAction?: (i: LogInput) => Promise<unknown>;
  title?: string;
}) {
  const [logs, setLog] = useOptimistic(initial, (s, a: { key: string; status: Status | null }) => {
    const n = { ...s };
    if (a.status) n[a.key] = a.status;
    else delete n[a.key];
    return n;
  });
  const [, start] = useTransition();

  function mark(d: Dose, status: Status | null) {
    const key = logKey(d.item.id, today, d.slot);
    start(async () => {
      setLog({ key, status });
      await logAction({ itemId: d.item.id, day: today, slot: d.slot, status });
    });
  }

  const groups = (["morning", "afternoon", "night"] as Slot[]).map((slot) => ({ slot, doses: doses.filter((d) => d.slot === slot) })).filter((g) => g.doses.length);
  const done = doses.filter((d) => logs[logKey(d.item.id, today, d.slot)] === "taken").length;

  return (
    <section aria-labelledby="today-h">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id="today-h" className="text-[1.125rem] font-semibold">
          {title}
        </h2>
        <span className="num text-[0.8125rem] text-muted">
          {done} of {doses.length} taken
        </span>
      </div>
      <div className="mb-4 flex h-1.5 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
        <span className="rounded-full bg-pos transition-[width] duration-500" style={{ width: `${doses.length ? (done / doses.length) * 100 : 0}%` }} />
      </div>

      <ol className="space-y-5">
        {groups.map((g) => (
          <li key={g.slot}>
            <div className="mb-2 flex items-center gap-2">
              <SlotIcon slot={g.slot} className="size-6" />
              <h3 className="text-[0.8125rem] font-semibold uppercase tracking-[0.06em] text-ink-2">{SLOT_NAME[g.slot]}</h3>
            </div>
            <ul className="panel rows overflow-hidden">
              {g.doses.map((d) => {
                const st = logs[logKey(d.item.id, today, d.slot)];
                const late = !st && isLate(d, now);
                return (
                  <li key={d.item.id + d.slot} className={`flex items-center gap-3 px-4 py-3.5 transition-colors ${st === "taken" ? "bg-pos-soft/40" : ""}`}>
                    <div className="min-w-0 flex-1">
                      <p className={`font-medium leading-snug ${st === "taken" ? "text-ink-2 line-through decoration-ink/25" : ""}`}>
                        {d.item.name} <span className="font-normal text-muted">{d.item.strength}</span>
                      </p>
                      <p className="mt-0.5 text-[0.8125rem] text-muted">
                        <span className="num">{clock(d.time)}</span> · {qtyLabel(d.item, d.qty)} · {d.label}
                      </p>
                      {late && <p className="mt-1 text-[0.75rem] font-semibold text-warn">Due since {clock(d.time)}</p>}
                      {st === "skipped" && <p className="mt-1 text-[0.75rem] font-semibold text-muted">Skipped</p>}
                    </div>
                    {st ? (
                      <button type="button" onClick={() => mark(d, null)} className="btn btn-ghost size-14 px-0" aria-label={`Undo ${d.item.name}`}>
                        {st === "taken" ? (
                          <span className="grid size-7 place-items-center rounded-full bg-pos text-white">
                            <Check className="size-4" strokeWidth={3} aria-hidden />
                          </span>
                        ) : (
                          <Undo2 className="size-4" aria-hidden />
                        )}
                      </button>
                    ) : (
                      <div className="flex shrink-0 gap-1.5">
                        <button type="button" onClick={() => mark(d, "skipped")} className="btn btn-secondary size-14 px-0" aria-label={`Skip ${d.item.name}`} title="Skip">
                          <X className="size-5" aria-hidden />
                        </button>
                        <button type="button" onClick={() => mark(d, "taken")} className="btn btn-primary">
                          <Check className="size-5" aria-hidden /> Taken
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
