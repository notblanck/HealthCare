import Link from "next/link";
import { ArrowRight, CalendarCheck, Check, Landmark, ListTodo, Pill, QrCode, ScanLine } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { loadHousehold } from "@/lib/household";
import { loadFamilyMeds, REFILL_MIN_DAYS, REFILL_NOTICE_DAYS, schedulable } from "@/lib/family-meds";
import { familyTimeline, loadFamilyRecords } from "@/lib/family-facts";
import { EventRow } from "@/components/checkups/EventRow";
import { whatToDoNow } from "@/lib/whattodo";
import { ageText, pregnancyWeeks } from "@/lib/members";
import { dosesForDay, istNow, logIndex, logKey, qtyLabel } from "@/lib/schedule";
import { clock, greeting, weekday } from "@/lib/format";
import { logMemberDose } from "@/app/actions/medicines";
import { PersonaBadge } from "@/components/Persona";
import { ComingSoon } from "@/components/ComingSoon";
import { Speak } from "@/components/Speak";
import { DoseTimeline } from "@/components/patient/DoseTimeline";

export const metadata = { title: "Home" };

const ACTIONS = [
  { href: "/b/medicines", label: "Scan prescription", icon: ScanLine, cls: "bg-ink text-white" },
  { href: "/b/medicines", label: "My medicines", icon: Pill, cls: "bg-rx-soft text-rx" },
  { href: "/b/schemes", label: "Schemes", icon: Landmark, cls: "bg-accent-soft text-accent" },
  { href: "/b/checkups", label: "Checkups", icon: CalendarCheck, cls: "bg-pregnant-soft text-pregnant" },
];

export default async function Home({ searchParams }: { searchParams: Promise<{ consent?: string; m?: string }> }) {
  const profile = await requireRole("beneficiary");
  const { consent, m } = await searchParams;
  const hh = await loadHousehold(profile.household_id!);
  const now = istNow();
  // the demo test member exists only for the sensitive-condition check
  const family = hh.members.filter((x) => !x.name.startsWith("Test-"));
  const me = family.find((x) => x.name === profile.display_name) ?? family[0];
  const member = family.find((x) => x.id === m) ?? me;

  const [data, rec] = await Promise.all([loadFamilyMeds(family.map((x) => x.id), hh.today), loadFamilyRecords(family.map((x) => x.id))]);
  const timeline = familyTimeline(family, rec.completions, rec.conditions, hh.today);
  const nextCheckup = timeline.find((e) => ["overdue", "due", "upcoming"].includes(e.status));
  const todos = whatToDoNow({
    members: family,
    rx: data.rx,
    logs: data.logs,
    actions: data.actions,
    today: hh.today,
    now,
    refillMinDays: REFILL_MIN_DAYS,
    refillNoticeDays: REFILL_NOTICE_DAYS,
    checkups: timeline,
  });
  const doses = dosesForDay(schedulable(data.rx.filter((r) => r.patient_id === member.id)), hh.today);
  const idx = logIndex(data.logs);
  const initial = Object.fromEntries(doses.flatMap((d) => (idx.has(logKey(d.item.id, hh.today, d.slot)) ? [[logKey(d.item.id, hh.today, d.slot), idx.get(logKey(d.item.id, hh.today, d.slot))!]] : [])));

  const spoken = [
    `${greeting()}, ${me.name}.`,
    todos.length ? `What to do now. ${todos.map((t) => t.text).join(" ")}` : "Nothing urgent to do now.",
    doses.length
      ? `${member.name}'s medicines today. ${doses.map((d) => `${d.item.name}, ${qtyLabel(d.item, d.qty)}, ${d.label.toLowerCase()}, at ${clock(d.time)}.`).join(" ")}`
      : `${member.name} has no medicines scheduled today.`,
  ].join(" ");

  return (
    <div className="space-y-6">
      {consent && (
        <p role="status" className="rise flex items-center gap-2 rounded-xl bg-pos-soft px-4 py-3 font-medium text-pos">
          <Check className="size-5" aria-hidden /> Permission recorded. Welcome to Scripd.
        </p>
      )}
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[0.875rem] font-medium text-muted">{weekday()}</p>
          <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.03em]">
            {greeting()}, {me.name}
          </h1>
        </div>
        <div className="shrink-0">
          <Speak text={spoken} />
        </div>
      </header>

      <nav aria-label="Family member" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {family.map((x) => (
          <Link
            key={x.id}
            href={`/b?m=${x.id}`}
            aria-current={x.id === member.id ? "true" : undefined}
            className={`panel block min-w-[9.5rem] shrink-0 p-3 transition-shadow ${x.id === member.id ? "shadow-[0_0_0_2px_var(--color-ink),var(--shadow-sm)]" : "hover:bg-sunken"}`}
          >
            <span className="block font-semibold">{x.name}</span>
            <span className="block text-[0.875rem] text-muted">{x.persona === "pregnant" ? `${pregnancyWeeks(x.lmp_date, hh.today)} weeks pregnant` : ageText(x, hh.today)}</span>
            <span className="mt-2 block">
              <PersonaBadge persona={x.persona} />
            </span>
          </Link>
        ))}
      </nav>

      <section aria-labelledby="todo-h" className="panel overflow-hidden">
        <h2 id="todo-h" className="flex items-center gap-2 border-b border-line px-4 py-3 text-[1.125rem] font-semibold">
          <ListTodo className="size-5" aria-hidden /> What to do now
        </h2>
        {todos.length === 0 ? (
          <p className="px-4 py-4 text-ink-2">Nothing to do right now.</p>
        ) : (
          <ul className="rows">
            {todos.map((t) => (
              <li key={t.key}>
                <Link href={t.href} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-sunken">
                  <span className={`size-2.5 shrink-0 rounded-full ${t.kind === "review" ? "bg-warn" : t.kind === "late_dose" ? "bg-neg" : "bg-accent"}`} aria-hidden />
                  <span className="min-w-0 flex-1">{t.text}</span>
                  <ArrowRight className="size-5 shrink-0 text-faint" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <nav aria-label="Main actions" className="grid grid-cols-4 gap-2">
        {ACTIONS.map(({ href, label, icon: Icon, cls }) => (
          <Link key={label} href={`${href}?m=${member.id}`} className="flex min-h-[104px] flex-col items-center gap-2 rounded-2xl p-1 text-center text-[0.8125rem] font-semibold leading-tight hover:bg-ink/[0.03]">
            <span className={`grid size-14 place-items-center rounded-full ${cls}`}>
              <Icon className="size-6" aria-hidden />
            </span>
            {label}
          </Link>
        ))}
      </nav>

      {doses.length > 0 ? (
        <DoseTimeline doses={doses} initial={initial} today={hh.today} now={now} logAction={logMemberDose} title={`${member.name}’s medicines today`} />
      ) : (
        <div className="panel p-4">
          <p className="font-semibold">{member.name} has no medicines scheduled today</p>
          <Link href={`/b/medicines?m=${member.id}`} className="mt-1 inline-flex min-h-11 items-center font-medium text-accent underline">
            Scan or type a prescription
          </Link>
        </div>
      )}

      {nextCheckup && (
        <section aria-labelledby="next-h" className="space-y-2">
          <div className="flex items-baseline justify-between">
            <h2 id="next-h" className="text-[1.125rem] font-semibold">
              Next checkup
            </h2>
            <Link href="/b/checkups" className="inline-flex min-h-11 items-center font-medium text-accent underline">
              All checkups
            </Link>
          </div>
          <EventRow e={nextCheckup} who={family.find((x) => x.id === nextCheckup.memberId)!.name} persona={family.find((x) => x.id === nextCheckup.memberId)!.persona} />
        </section>
      )}

      <Link href="/b/family" className="btn btn-secondary w-full">
        <QrCode className="size-5" aria-hidden /> Show my health QR
      </Link>

      <div className="space-y-2">
        <ComingSoon module="teleconsult" />
        <ComingSoon module="voice_assistant" />
      </div>
    </div>
  );
}
