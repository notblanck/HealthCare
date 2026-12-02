import Link from "next/link";
import { Info } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { loadHousehold } from "@/lib/household";
import { familyTimeline, loadFamilyRecords, suggestedFor, confirmedFor, visibleMembers } from "@/lib/family-facts";
import { addDays } from "@/lib/schedule";
import { schedules } from "@/data";
import { dateLong } from "@/lib/format";
import { EventRow } from "@/components/checkups/EventRow";
import { AskVhn } from "@/components/family/AskVhn";
import { ComingSoon } from "@/components/ComingSoon";
import { BeingChecked } from "@/components/DataStatus";

export const metadata = { title: "Checkups" };

const HORIZON_DAYS = 120;

export default async function Checkups({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const profile = await requireRole("beneficiary");
  const { m } = await searchParams;
  const hh = await loadHousehold(profile.household_id!);
  const family = visibleMembers(hh.members);
  const shown = family.filter((x) => !m || m === "all" || x.id === m);
  const rec = await loadFamilyRecords(family.map((x) => x.id));
  const events = familyTimeline(shown, rec.completions, rec.conditions, hh.today);
  const horizon = addDays(hh.today, HORIZON_DAYS);
  const act = events.filter((e) => e.status === "overdue" || e.status === "due");
  const soon = events.filter((e) => (e.status === "upcoming" && e.date! <= horizon) || e.status === "waiting");
  const ongoing = events.filter((e) => e.status === "ongoing");
  const done = rec.completions
    .filter((c) => shown.some((x) => x.id === c.member_id))
    .sort((a, b) => b.done_on.localeCompare(a.done_on))
    .slice(0, 8);
  const person = (id: string) => family.find((x) => x.id === id)!;
  const phc = hh.phc;
  const ruleName = (id: string) => schedules.rules.find((r) => r.id === id)?.name ?? id;

  // an elder whose diabetes / BP is only suggested from medicines: no NCD schedule until confirmed (guardrail 20)
  const pendingConfirm = shown.filter((x) => x.persona === "elder" && suggestedFor(rec.conditions, x.id).some((c) => ["diabetes", "hypertension"].includes(c)) && !confirmedFor(rec.conditions, x.id).some((c) => ["diabetes", "hypertension"].includes(c)));

  return (
    <div className="space-y-5">
      <h1 className="text-[1.5rem] font-semibold tracking-[-0.03em]">Checkups</h1>
      <nav aria-label="Family member" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {[{ id: "all", name: "Everyone" }, ...family].map((x) => {
          const on = (m ?? "all") === x.id;
          return (
            <Link
              key={x.id}
              href={`/b/checkups?m=${x.id}`}
              aria-current={on ? "true" : undefined}
              className={`flex min-h-12 shrink-0 items-center rounded-full px-4 font-semibold ${on ? "bg-ink text-white" : "bg-surface text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:bg-sunken"}`}
            >
              {x.name}
            </Link>
          );
        })}
      </nav>

      {phc && (
        <p className="flex flex-wrap items-center gap-2 text-[0.9375rem] text-ink-2">
          Your PHC: {phc.name}
          {phc.ncd_clinic_day && ` · NCD clinic on ${phc.ncd_clinic_day[0].toUpperCase()}${phc.ncd_clinic_day.slice(1)}s`}
          {phc.vaccination_day && ` · vaccination on ${phc.vaccination_day[0].toUpperCase()}${phc.vaccination_day.slice(1)}s`}
          <BeingChecked status={phc.status} />
        </p>
      )}

      {pendingConfirm.map((x) => (
        <p key={x.id} className="flex gap-2 rounded-xl bg-accent-soft p-4 text-accent">
          <Info className="mt-0.5 size-5 shrink-0" aria-hidden />
          <span>
            {x.name}&rsquo;s blood sugar and BP checkups start once your health worker or doctor confirms them. They are suggested only because of the medicines.
          </span>
        </p>
      ))}

      <section aria-labelledby="now-h" className="space-y-3">
        <h2 id="now-h" className="text-[1.25rem] font-semibold">
          Needs doing
        </h2>
        {act.length === 0 && <p className="panel p-4 text-ink-2">Nothing overdue or due right now.</p>}
        {act.map((e) => (
          <div key={e.memberId + e.ruleId + e.date} className="space-y-2">
            <EventRow e={e} who={person(e.memberId).name} persona={person(e.memberId).persona} />
            {e.status === "overdue" && <AskVhn memberId={e.memberId} topic="checkup" text={`${person(e.memberId).name}: ${e.name} is overdue.`} vhn={hh.worker?.name} />}
          </div>
        ))}
      </section>

      {soon.length > 0 && (
        <section aria-labelledby="soon-h" className="space-y-3">
          <h2 id="soon-h" className="text-[1.25rem] font-semibold">
            Coming up
          </h2>
          {soon.map((e) => (
            <EventRow key={e.memberId + e.ruleId + e.date} e={e} who={person(e.memberId).name} persona={person(e.memberId).persona} />
          ))}
        </section>
      )}

      {ongoing.length > 0 && (
        <section aria-labelledby="ongoing-h" className="space-y-3">
          <h2 id="ongoing-h" className="text-[1.25rem] font-semibold">
            Every day
          </h2>
          {ongoing.map((e) => (
            <EventRow key={e.memberId + e.ruleId} e={e} who={person(e.memberId).name} persona={person(e.memberId).persona} />
          ))}
        </section>
      )}

      {done.length > 0 && (
        <details className="panel p-4">
          <summary className="min-h-11 cursor-pointer font-semibold">Done recently ({done.length})</summary>
          <ul className="mt-2 space-y-1.5 text-ink-2">
            {done.map((c) => (
              <li key={c.member_id + c.rule_id + c.occurrence}>
                {person(c.member_id).name}: {ruleName(c.rule_id)} · {dateLong(c.done_on)}
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="space-y-2">
        <ComingSoon module="abha" />
        <ComingSoon module="programme_sync" />
      </div>
    </div>
  );
}
