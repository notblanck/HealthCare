import { CheckCircle2, Clock3, Package } from "lucide-react";
import { dateLong } from "@/lib/format";
import type { Scheme } from "@/lib/schemes/match";
import type { Stage } from "@/lib/family-facts";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/**
 * A staged benefit shown like a payment history (PRD §3.2). Read-only: the
 * state system is the source of truth, and Scripd never holds or pays money.
 */
export function StageTracker({ scheme, stages }: { scheme: Scheme; stages: Stage[] }) {
  if (scheme.benefit.type !== "staged") return null;
  const b = scheme.benefit;
  const byStage = new Map(stages.map((s) => [s.stage, s]));
  const received = b.stages.filter((s) => byStage.get(s.n)?.status === "received").reduce((a, s) => a + s.inr, 0);
  const pending = b.total_inr - received;
  return (
    <section aria-label={`${scheme.name} stages`} className="mt-3 overflow-hidden rounded-xl bg-sunken">
      <div className="grid grid-cols-2 gap-2 p-3">
        <div className="rounded-lg bg-pos-soft p-3">
          <p className="text-[0.8125rem] text-pos">Received</p>
          <p className="num text-[1.375rem] font-bold text-pos">{inr(received)}</p>
        </div>
        <div className="rounded-lg bg-surface p-3 shadow-[inset_0_0_0_1px_var(--color-line)]">
          <p className="text-[0.8125rem] text-muted">Not yet received</p>
          <p className="num text-[1.375rem] font-bold">{inr(pending)}</p>
        </div>
      </div>
      <ol className="divide-y divide-line border-t border-line bg-surface">
        {b.stages.map((s) => {
          const st = byStage.get(s.n);
          const got = st?.status === "received";
          return (
            <li key={s.n} className="flex items-center gap-3 px-3 py-3">
              {got ? <CheckCircle2 className="size-6 shrink-0 text-pos" aria-hidden /> : <Clock3 className="size-6 shrink-0 text-faint" aria-hidden />}
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  Stage {s.n}: {s.kind === "kit" ? "Nutrition kit" : inr(s.inr)}
                </p>
                <p className="text-[0.875rem] text-muted">
                  {s.label.replace(/^.*— /, "")}
                  {got && st?.status_on ? ` · received ${dateLong(st.status_on)}` : st?.expected_on ? ` · expected around ${dateLong(st.expected_on)}` : ""}
                </p>
              </div>
              <span className={`badge ${got ? "badge-pos" : "badge-neutral"}`}>
                {s.kind === "kit" && <Package className="size-3.5" aria-hidden />}
                {s.kind === "kit" ? `${inr(s.inr)} value` : got ? "Received" : "Pending"}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="border-t border-line px-3 py-2 text-[0.8125rem] text-muted">
        Up to {inr(b.total_inr)} in {b.stages.length} stages, one benefit{b.includes.length ? ` (${b.includes.join(", ")} is part of it, not extra)` : ""}. Demo record: the real status
        comes from PICME. Scripd never holds or pays money.
      </p>
    </section>
  );
}
