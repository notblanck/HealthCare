import { CalendarClock, Navigation } from "lucide-react";
import { Digipin } from "@/components/Digipin";
import { dateDay } from "@/lib/format";
import { directionsUrl } from "@/lib/geo";
import { followUp } from "@/lib/schedule";
import type { Clinic } from "@/lib/patient-data";

/** The next doctor visit, with the clinic's DIGIPIN and a directions link. */
export function VisitCard({ on, note, doctor, clinicName, clinic, today, compact = false }: {
  on: string;
  note: string | null;
  doctor: string;
  clinicName: string | null;
  clinic: Clinic | null | undefined;
  today: string;
  compact?: boolean;
}) {
  const f = followUp(on, today)!;
  const when =
    f.kind === "overdue" ? `${f.days} day${f.days === 1 ? "" : "s"} overdue` : f.kind === "today" ? "Today" : f.kind === "tomorrow" ? "Tomorrow" : `In ${f.days} days`;
  const tone = f.kind === "overdue" ? "badge-neg" : f.kind === "today" || f.kind === "tomorrow" ? "badge-warn" : "badge-neutral";
  return (
    <article className={`panel overflow-hidden ${f.kind === "overdue" ? "shadow-[0_0_0_1px_#f1c3bf,var(--shadow-sm)]" : ""}`}>
      <div className="flex items-start gap-3 p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-rx-soft text-rx">
          <CalendarClock className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[0.8125rem] font-medium text-muted">Next visit</p>
            <span className={`badge ${tone}`}>{when}</span>
          </div>
          <p className="mt-0.5 text-[1.25rem] font-semibold tracking-[-0.02em]">{dateDay(on)}</p>
          <p className="text-[0.875rem] text-ink-2">
            {doctor}
            {clinicName ? ` · ${clinicName}` : ""}
          </p>
          {note && !compact && <p className="mt-2 text-[0.8125rem] leading-relaxed text-muted">{note}</p>}
        </div>
      </div>
      {clinic && (
        <div className="flex items-center gap-3 border-t border-line bg-sunken px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted">Clinic DIGIPIN</p>
            <Digipin code={clinic.digipin} label={false} />
          </div>
          <a href={directionsUrl(clinic.lat, clinic.lng)} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
            <Navigation className="size-4" aria-hidden /> Directions
          </a>
        </div>
      )}
    </article>
  );
}
