"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, PackageCheck } from "lucide-react";
import { dispense } from "@/app/actions/pharmacy";
import { pattern } from "@/lib/schedule";
import type { RxItem } from "@/lib/rx-types";

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/**
 * Dispense against the prescription. The database refuses anything beyond
 * what was prescribed, so the same slip cannot be filled twice.
 */
export function DispensePanel({ code, items }: { code: string; items: RxItem[] }) {
  const router = useRouter();
  const left = (i: RxItem) => Math.max(0, i.total - i.dispensed);
  const [qty, setQty] = useState<Record<string, number>>(() => Object.fromEntries(items.map((i) => [i.id, left(i)])));
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const anything = items.some((i) => (qty[i.id] ?? 0) > 0);
  const allDone = items.every((i) => left(i) === 0);

  return (
    <section className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="font-semibold">Dispense</h2>
        {allDone && <span className="badge badge-pos">Fully dispensed</span>}
      </div>
      <table className="tbl">
        <thead>
          <tr>
            <th>Medicine</th>
            <th>Schedule</th>
            <th className="r">Prescribed</th>
            <th className="r">Given</th>
            <th className="r">Give now</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td>
                <p className="font-medium">
                  {i.name} <span className="text-muted">{i.strength}</span>
                </p>
                <p className="text-[0.75rem] text-muted">
                  <span className="capitalize">{i.form}</span> · {i.dose}
                </p>
              </td>
              <td className="font-mono text-[0.8125rem]">
                {i.sos && i.morning + i.afternoon + i.night === 0 ? "SOS" : pattern(i)} {i.days ? `× ${i.days}d` : "· ongoing"}
              </td>
              <td className="r num">{fmt(i.total)}</td>
              <td className="r num">{fmt(i.dispensed)}</td>
              <td className="r">
                {left(i) === 0 ? (
                  <Check className="ml-auto size-4 text-pos" aria-label="Done" />
                ) : (
                  <input
                    type="number"
                    min={0}
                    max={left(i)}
                    step={0.5}
                    aria-label={`Quantity of ${i.name}`}
                    value={qty[i.id] ?? 0}
                    onChange={(e) => setQty({ ...qty, [i.id]: Math.max(0, Math.min(left(i), Number(e.target.value) || 0)) })}
                    className="field num ml-auto min-h-9 w-20 px-2 text-right"
                  />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex items-center justify-between gap-3 border-t border-line bg-sunken px-4 py-3">
        <p className="text-[0.75rem] text-muted">Quantities are doses (tablets, ml doses, puffs). Long-term lines allow a 30-day supply at a time.</p>
        <button
          type="button"
          className="btn btn-primary shrink-0"
          disabled={pending || !anything || allDone}
          onClick={() =>
            start(async () => {
              setError(null);
              const r = await dispense(
                code,
                items.map((i) => ({ item_id: i.id, qty: qty[i.id] ?? 0 })),
              );
              if (r.ok) {
                setDone(r.lines);
                router.refresh();
              } else setError(r.error);
            })
          }
        >
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <PackageCheck className="size-4" aria-hidden />} Dispense
        </button>
      </div>
      {error && (
        <p role="alert" className="border-t border-line px-4 py-3 text-[0.875rem] font-medium text-neg">
          {error}
        </p>
      )}
      {done !== null && !error && (
        <p role="status" className="border-t border-line bg-pos-soft px-4 py-3 text-[0.875rem] font-medium text-pos">
          Dispensed {done} line{done === 1 ? "" : "s"}. Recorded against this prescription.
        </p>
      )}
    </section>
  );
}
