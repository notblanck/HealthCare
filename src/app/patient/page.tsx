import Link from "next/link";
import { ArrowRight, BellRing, FileText, Flame, Inbox, ScanLine, Truck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { loadPatient, ORDER_STATUS } from "@/lib/patient-data";
import { adherence, addDays, courseEnd, dosesForDay, isLate, istNow, logKey, nextDose, logIndex, streak, type Item } from "@/lib/schedule";
import { clock, dateShort, firstName, greeting, plural, weekday } from "@/lib/format";
import { formatRxCode } from "@/lib/rx";
import { DoseTimeline } from "@/components/patient/DoseTimeline";
import { VisitCard } from "@/components/patient/VisitCard";
import { SlotIcon } from "@/components/Slot";

export const metadata = { title: "Today" };

export default async function PatientHome() {
  const profile = await requireRole("patient");
  const { today, patient, prescriptions, logs, orders, clinics } = await loadPatient(profile.patient_id!);
  const now = istNow();

  const received = prescriptions.filter((r) => r.received_at);
  const waiting = prescriptions.filter((r) => !r.received_at);
  const items: Item[] = received.flatMap((r) => r.prescription_items);
  const doses = dosesForDay(items, today);
  const idx = logIndex(logs);
  const initial = Object.fromEntries(doses.flatMap((d) => (idx.has(logKey(d.item.id, today, d.slot)) ? [[logKey(d.item.id, today, d.slot), idx.get(logKey(d.item.id, today, d.slot))!]] : [])));
  const next = nextDose(doses, idx, today);
  const week = adherence(items, logs, addDays(today, -7), addDays(today, -1));
  const run = streak(items, logs, today);
  const sosItems = items.filter((i) => i.sos && (i.end_on === null || i.end_on >= today));

  // the earliest follow-up that is upcoming or overdue by at most 30 days
  const visit = received
    .filter((r) => r.follow_up_on && r.follow_up_on >= addDays(today, -30))
    .sort((a, b) => a.follow_up_on!.localeCompare(b.follow_up_on!))[0];
  const active = received.filter((r) => {
    const end = courseEnd(r.prescription_items);
    return end === null || end >= today;
  });
  const openOrders = orders.filter((o) => ["placed", "packed", "out_for_delivery"].includes(o.status));

  return (
    <div className="space-y-6">
      <header className="rise">
        <p className="text-[0.8125rem] font-medium text-muted">{weekday()}</p>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.03em]">
          {greeting()}, {firstName(patient.name)}
        </h1>
        {patient.caregiver_note && <p className="mt-1 text-[0.8125rem] text-muted">{patient.caregiver_note}</p>}
      </header>

      {waiting.map((r) => (
        <article key={r.id} className="rise rise-2 overflow-hidden rounded-[var(--radius-panel)] bg-ink text-white shadow-[var(--shadow-md)]">
          <div className="flex items-start gap-3 p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10">
              <Inbox className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="font-semibold">New prescription from {r.doctor_name}</p>
              <p className="mt-0.5 text-[0.8125rem] text-white/65">
                {r.clinic_name} · {plural(r.prescription_items.length, "medicine")} · code <span className="font-mono">{formatRxCode(r.code)}</span>
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 px-4 pb-4">
            <Link href="/patient/scan" className="btn bg-white text-ink hover:bg-white/90">
              <ScanLine className="size-4" aria-hidden /> Scan the slip
            </Link>
            <Link href={`/rx/${r.code}`} className="btn bg-white/10 text-white hover:bg-white/15">
              Open <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </article>
      ))}

      {next && (
        <section className={`panel rise rise-2 flex items-center gap-4 p-4 ${isLate(next, now) ? "shadow-[0_0_0_1.5px_var(--color-warn),var(--shadow-sm)]" : ""}`} aria-label="Next dose">
          <SlotIcon slot={next.slot} className="size-12" />
          <div className="min-w-0 flex-1">
            <p className={`text-[0.8125rem] font-medium ${isLate(next, now) ? "text-warn" : "text-muted"}`}>
              {isLate(next, now) ? `Due since ${clock(next.time)}` : `Next dose · ${clock(next.time)}`}
            </p>
            <p className="truncate text-[1.125rem] font-semibold tracking-[-0.01em]">
              {next.item.name} {next.item.strength}
            </p>
            <p className="text-[0.8125rem] text-ink-2">{next.label}</p>
          </div>
          <BellRing className="size-5 shrink-0 text-muted" aria-hidden />
        </section>
      )}

      {doses.length > 0 ? (
        <DoseTimeline doses={doses} initial={initial} today={today} now={now} />
      ) : (
        received.length > 0 && (
          <div className="panel p-5 text-center">
            <p className="font-semibold">No medicines scheduled today</p>
            <p className="mt-1 text-[0.875rem] text-muted">All your courses are complete.</p>
          </div>
        )
      )}

      {sosItems.length > 0 && (
        <section className="panel p-4">
          <p className="text-[0.8125rem] font-semibold">Only when needed</p>
          <ul className="mt-2 space-y-1.5 text-[0.875rem]">
            {sosItems.map((i) => (
              <li key={i.id}>
                <span className="font-medium">{i.name}</span> <span className="text-muted">{i.strength} · {i.dose}{i.instructions ? ` · ${i.instructions}` : ""}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {items.length > 0 && (
        <section className="grid grid-cols-2 gap-3">
          <div className="panel p-4">
            <p className="text-[0.8125rem] text-muted">Last 7 days</p>
            <p className="num mt-1 text-[1.75rem] font-semibold leading-none tracking-[-0.03em]">{week.pct === null ? "—" : `${week.pct}%`}</p>
            <p className="mt-1 text-[0.75rem] text-muted">{week.due ? `${week.taken} of ${week.due} doses taken` : "No doses yet"}</p>
          </div>
          <div className="panel p-4">
            <p className="text-[0.8125rem] text-muted">Streak</p>
            <p className="num mt-1 flex items-center gap-1.5 text-[1.75rem] font-semibold leading-none tracking-[-0.03em]">
              {run}
              <Flame className={`size-5 ${run >= 3 ? "text-morning" : "text-faint"}`} aria-hidden />
            </p>
            <p className="mt-1 text-[0.75rem] text-muted">{run === 1 ? "day" : "days"} with every dose</p>
          </div>
        </section>
      )}

      {visit && (
        <VisitCard
          on={visit.follow_up_on!}
          note={visit.follow_up_note}
          doctor={visit.doctor_name}
          clinicName={visit.clinic_name}
          clinic={visit.clinic_id ? clinics.get(visit.clinic_id) : null}
          today={today}
        />
      )}

      {openOrders.map((o) => (
        <Link key={o.id} href={`/rx/${prescriptions.find((r) => r.id === o.rx_id)?.code}`} className="panel flex items-center gap-3 p-4 transition-colors hover:bg-sunken">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
            <Truck className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-medium">{o.pharmacies?.name}</p>
            <p className="text-[0.8125rem] text-muted">{o.mode === "delivery" ? "Home delivery" : "Pickup"} · placed {dateShort(o.placed_at)}</p>
          </div>
          <span className={`badge badge-${ORDER_STATUS[o.status].tone}`}>{ORDER_STATUS[o.status].label}</span>
        </Link>
      ))}

      {active.length > 0 && (
        <section>
          <h2 className="mb-3 text-[1.0625rem] font-semibold">Active prescriptions</h2>
          <ul className="panel rows overflow-hidden">
            {active.map((r) => {
              const end = courseEnd(r.prescription_items);
              return (
                <li key={r.id}>
                  <Link href={`/rx/${r.code}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-sunken">
                    <FileText className="size-5 shrink-0 text-muted" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{r.diagnosis ?? "Prescription"}</p>
                      <p className="text-[0.8125rem] text-muted">
                        {r.doctor_name} · {plural(r.prescription_items.length, "medicine")} · {end ? `till ${dateShort(end)}` : "ongoing"}
                      </p>
                    </div>
                    {!r.verified && <span className="badge badge-warn">AI-read</span>}
                    <ArrowRight className="size-4 shrink-0 text-faint" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {prescriptions.length === 0 && (
        <div className="panel p-6 text-center">
          <p className="font-semibold">No prescriptions yet</p>
          <p className="mt-1 text-[0.875rem] text-muted">Scan the QR on your doctor&rsquo;s slip, or take a photo of a paper prescription.</p>
          <Link href="/patient/scan" className="btn btn-primary mt-4">
            <ScanLine className="size-4" aria-hidden /> Scan a prescription
          </Link>
        </div>
      )}
    </div>
  );
}
