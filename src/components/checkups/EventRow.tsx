import { AlertCircle, CalendarClock, CheckCircle2, Hourglass, Repeat } from "lucide-react";
import type { CheckupEvent } from "@/lib/checkups/schedule";
import { dateLong, dateSmart as dateDay } from "@/lib/format";
import { BeingChecked } from "@/components/DataStatus";
import type { Persona } from "@/components/Persona";

const DOT: Record<string, string> = { elder: "bg-elder", pregnant: "bg-pregnant", child: "bg-child", other: "bg-ink-2" };
const TEST: Record<string, string> = { bp: "BP", sugar_random: "Sugar", hba1c: "HbA1c", hb: "Hb", weight: "Weight", ogtt: "Sugar test (OGTT)" };

/** One checkup in the family timeline. Status is always a word and an icon, never colour alone. */
export function EventRow({ e, who, persona }: { e: CheckupEvent; who: string; persona: Persona | null }) {
  const { Icon, word, cls } =
    e.status === "overdue"
      ? { Icon: AlertCircle, word: "Overdue", cls: "text-neg" }
      : e.status === "due"
        ? { Icon: CalendarClock, word: "Due now", cls: "text-warn" }
        : e.status === "done"
          ? { Icon: CheckCircle2, word: "Done", cls: "text-pos" }
          : e.status === "ongoing"
            ? { Icon: Repeat, word: "Ongoing", cls: "text-accent" }
            : e.status === "waiting"
              ? { Icon: Hourglass, word: "Later", cls: "text-muted" }
              : { Icon: CalendarClock, word: "Coming up", cls: "text-ink-2" };
  const when =
    e.status === "done" && e.doneOn
      ? `Done ${dateLong(e.doneOn)}`
      : e.status === "overdue" && e.windowEnd
        ? `Was due by ${dateDay(e.windowEnd)}`
        : e.status === "ongoing"
          ? `Since ${dateDay(e.date!)}${e.reason ? ` · ${e.reason.toLowerCase()}` : ""}`
          : e.status === "waiting"
            ? (e.reason ?? "")
            : e.status === "due" && e.windowEnd && e.date && e.date !== e.windowEnd
              ? `${e.date < e.windowEnd ? `From ${dateDay(e.date)} to ${dateDay(e.windowEnd)}` : dateDay(e.date)}`
              : e.date
                ? dateDay(e.date)
                : "";
  return (
    <article className={`panel p-4 ${e.status === "overdue" ? "shadow-[0_0_0_1.5px_#f1c3bf,var(--shadow-sm)]" : ""}`}>
      <div className="flex items-start gap-3">
        <Icon className={`mt-0.5 size-6 shrink-0 ${cls}`} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className={`text-[0.8125rem] font-semibold uppercase tracking-[0.05em] ${cls}`}>{word}</p>
          <h3 className="text-[1.0625rem] font-semibold leading-snug">{e.name}</h3>
          <p className="flex items-center gap-2 text-ink-2">
            <span className={`size-2.5 rounded-full ${DOT[persona ?? "other"]}`} aria-hidden />
            {who}
          </p>
          {when && <p className={`mt-1 ${e.status === "overdue" ? "font-medium text-neg" : "text-ink-2"}`}>{when}</p>}
          {e.lastDone && <p className="text-[0.875rem] text-muted">Last done {dateLong(e.lastDone)}</p>}
          {e.status === "due" && e.reason && <p className="text-[0.875rem] text-muted">{e.reason}</p>}
          {e.status === "upcoming" && e.reason && <p className="text-[0.875rem] text-muted">{e.reason}</p>}
          {e.items.length > 0 && <p className="mt-1 text-[0.9375rem]">{e.items.join(" · ")}</p>}
          {e.tests.length > 0 && e.kind !== "vaccine" && <p className="mt-1 text-[0.9375rem] text-ink-2">Checks: {e.tests.map((t) => TEST[t] ?? t).join(", ")}</p>}
          {e.status === "not_available" && <p className="mt-1 text-muted">Not yet available</p>}
          <div className="mt-2">
            <BeingChecked status={e.dataStatus} />
          </div>
        </div>
      </div>
    </article>
  );
}
