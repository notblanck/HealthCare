import { Info } from "lucide-react";
import { PatternDots } from "@/components/Slot";
import { dateDay } from "@/lib/format";
import { course, FOOD_LABEL, frequency, pattern, type Item } from "@/lib/schedule";

/** One medicine, explained for the patient: what it is for, how much, when, and until when. */
export function MedicineCard({ item, today, adherencePct }: { item: Item; today: string; adherencePct?: number | null }) {
  const c = course(item, today);
  const progress = c.state === "active" && c.of ? c.day / c.of : c.state === "done" ? 1 : 0;
  return (
    <article className="panel overflow-hidden">
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[1.0625rem] font-semibold leading-snug tracking-[-0.01em]">
              {item.name} <span className="font-medium text-muted">{item.strength}</span>
            </h3>
            <p className="mt-0.5 text-[0.8125rem] capitalize text-muted">{item.form}</p>
          </div>
          {c.state === "done" ? (
            <span className="badge badge-neutral">Course done</span>
          ) : c.state === "upcoming" ? (
            <span className="badge badge-accent">Starts in {c.startsIn}d</span>
          ) : c.left === null ? (
            <span className="badge badge-accent">Ongoing</span>
          ) : (
            <span className={`badge ${c.left <= 1 ? "badge-warn" : "badge-pos"}`}>{c.left === 1 ? "Last day" : `${c.left} days left`}</span>
          )}
        </div>
        {item.purpose && <p className="mt-2 text-[0.875rem] leading-relaxed text-ink-2">{item.purpose}</p>}

        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 rounded-xl bg-sunken p-3 text-[0.8125rem]">
          <div>
            <dt className="text-muted">When</dt>
            <dd className="mt-0.5 flex items-center gap-2 font-medium">
              <PatternDots morning={item.morning} afternoon={item.afternoon} night={item.night} />
              <span className="font-mono">{pattern(item)}</span>
            </dd>
            <dd className="text-ink-2">{frequency(item)}</dd>
          </div>
          <div>
            <dt className="text-muted">How much</dt>
            <dd className="mt-0.5 font-medium">{item.dose}</dd>
            <dd className="text-ink-2">{FOOD_LABEL[item.food]}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-muted">Until</dt>
            <dd className="mt-0.5 font-medium">
              {item.end_on ? (
                <>
                  {dateDay(item.end_on)} <span className="font-normal text-ink-2">· {item.days} day{item.days === 1 ? "" : "s"} from {dateDay(item.start_on)}</span>
                </>
              ) : (
                "Keep taking until your doctor tells you to stop"
              )}
            </dd>
          </div>
        </dl>

        {item.instructions && (
          <p className="mt-3 flex gap-2 text-[0.8125rem] leading-relaxed text-ink-2">
            <Info className="mt-0.5 size-4 shrink-0 text-rx" aria-hidden />
            {item.instructions}
          </p>
        )}
      </div>
      {item.end_on && (
        <div className="flex items-center gap-3 border-t border-line px-4 py-2.5">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden>
            <span className="block h-full rounded-full bg-rx" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <span className="num text-[0.75rem] text-muted">
            {c.state === "active" ? `Day ${c.day} of ${c.of}` : c.state === "done" ? "Completed" : "Not started"}
            {adherencePct != null && ` · ${adherencePct}% taken`}
          </span>
        </div>
      )}
    </article>
  );
}
