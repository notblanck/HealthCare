/**
 * Checkup timeline engine (PRD §3.2 Checkups, §4.3). Turns the reviewed rules
 * in data/thiruvallur/schedules.json into dated events for one family member:
 * ANC visits and tests from the LMP, vaccines and child checks from the date
 * of birth, and NCD checks only for CONFIRMED diabetes / BP (guardrail 20).
 *
 * The database stores only what happened (schedule_completions); due dates
 * and statuses are always computed here. Pure: tests/checkups.test.ts.
 */
import type { z } from "zod";
import type { SchedulesFile } from "@/data/schemas";

type File = z.infer<typeof SchedulesFile>;
export type Rule = File["rules"][number];
type Offset = Rule["due"];

export type Completion = { rule_id: string; occurrence: number; done_on: string };

export type MemberFacts = {
  id: string;
  persona: "elder" | "pregnant" | "child" | "other" | null;
  dob: string | null;
  lmp_date: string | null;
  edd: string | null;
  confirmedConditions: string[];
};

export type Status = "overdue" | "due" | "upcoming" | "waiting" | "ongoing" | "done" | "not_available";

export type CheckupEvent = {
  memberId: string;
  ruleId: string;
  name: string;
  group: Rule["group"];
  kind: Rule["kind"];
  status: Status;
  date: string | null; // due date (or the next session date)
  windowEnd: string | null;
  doneOn: string | null;
  lastDone: string | null;
  items: string[]; // vaccine names
  tests: string[];
  reason: string | null;
  dataStatus: Rule["status"];
};

// ---------------------------------------------------------------- dates
const utc = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const iso = (d: Date) => d.toISOString().slice(0, 10);

export function addOffset(from: string, o: Partial<Pick<Offset, "days" | "weeks" | "months" | "years">>): string {
  const d = utc(from);
  if (o.years || o.months) {
    const months = (o.years ?? 0) * 12 + (o.months ?? 0);
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + months);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
  }
  d.setUTCDate(d.getUTCDate() + (o.weeks ?? 0) * 7 + (o.days ?? 0));
  return iso(d);
}
const daysBetween = (a: string, b: string) => Math.round((utc(b).getTime() - utc(a).getTime()) / 86_400_000);
const yearsOld = (dob: string, today: string) => {
  const [y1, m1, d1] = dob.split("-").map(Number);
  const [y2, m2, d2] = today.split("-").map(Number);
  return y2 - y1 - (m2 < m1 || (m2 === m1 && d2 < d1) ? 1 : 0);
};

/** Days after the due date before a one-off item without a window counts as overdue. */
const GRACE_DAYS = 28;

// ---------------------------------------------------------------- applicability
function applies(rule: Rule, m: MemberFacts, today: string) {
  const a = rule.applies as { persona?: string; max_age_years?: number; min_age_years?: number; confirmed_any?: string[]; active_medicine?: boolean };
  if (rule.kind === "refill" || a.active_medicine) return false; // refills live on Home and Medicines
  if (a.persona && a.persona !== m.persona) return false;
  if (a.max_age_years != null && (!m.dob || yearsOld(m.dob, today) >= a.max_age_years)) return false;
  if (a.min_age_years != null && (!m.dob || yearsOld(m.dob, today) < a.min_age_years)) return false;
  if (a.confirmed_any && !a.confirmed_any.some((c) => m.confirmedConditions.includes(c))) return false;
  return true;
}

function anchorDate(anchor: string, rule: Rule, m: MemberFacts, done: Completion[]): string | null | "never_done" {
  if (anchor === "dob") return m.dob;
  if (anchor === "lmp") return m.lmp_date;
  if (anchor === "delivery") return null; // no delivery recorded yet
  if (anchor === "last_done") {
    const last = done.filter((c) => c.rule_id === rule.id).sort((a, b) => b.done_on.localeCompare(a.done_on))[0];
    return last ? last.done_on : "never_done";
  }
  if (anchor.startsWith("done:")) return done.find((c) => c.rule_id === anchor.slice(5))?.done_on ?? null;
  return null;
}

// ---------------------------------------------------------------- the engine
export function memberCheckups(rules: Rule[], m: MemberFacts, done: Completion[], today: string, names: (ruleId: string) => string, vaccineName: (id: string) => string): CheckupEvent[] {
  const out: CheckupEvent[] = [];
  for (const rule of rules) {
    if (!applies(rule, m, today)) continue;
    const base = {
      memberId: m.id,
      ruleId: rule.id,
      name: rule.name,
      group: rule.group,
      kind: rule.kind,
      items: rule.items.map(vaccineName),
      tests: rule.tests,
      dataStatus: rule.status,
      doneOn: null as string | null,
      lastDone: null as string | null,
      windowEnd: null as string | null,
      reason: null as string | null,
    };
    if (!rule.content_available) {
      out.push({ ...base, status: "not_available", date: null });
      continue;
    }

    const anchor = anchorDate(rule.due.anchor, rule, m, done);
    if (anchor === null) {
      if (rule.due.anchor.startsWith("done:")) out.push({ ...base, status: "waiting", date: null, reason: `After ${names(rule.due.anchor.slice(5))}` });
      continue;
    }

    // recurring checks the patient has never had: due now
    if (anchor === "never_done") {
      out.push({ ...base, status: "due", date: today, reason: "Not recorded yet" });
      continue;
    }

    const due = addOffset(anchor, rule.due);
    const windowEnd = rule.window_end ? (() => {
      const a = anchorDate(rule.window_end.anchor, rule, m, done);
      return typeof a === "string" && a !== "never_done" ? addOffset(a, rule.window_end) : null;
    })() : null;
    const untilAnchor = rule.until ? anchorDate(rule.until.anchor, rule, m, done) : null;
    const until = rule.until && typeof untilAnchor === "string" && untilAnchor !== "never_done" ? addOffset(untilAnchor, rule.until) : null;

    // daily supplements: an ongoing item, not a visit
    if (rule.kind === "supplement" && rule.daily_for_days !== undefined && !rule.every) {
      const end = rule.daily_for_days ? addOffset(due, { days: rule.daily_for_days - 1 }) : m.edd;
      if (end && today > end) continue;
      out.push({ ...base, status: today >= due ? "ongoing" : "upcoming", date: due, windowEnd: end, reason: rule.daily_for_days ? `Every day for ${rule.daily_for_days} days` : "Every day" });
      continue;
    }

    // PMSMA: the next session day (9th / 24th) inside the window
    if (rule.kind === "pmsma" && rule.days_of_month) {
      if (windowEnd && today > windowEnd) continue;
      let d = today < due ? due : today;
      for (let i = 0; i < 40 && !rule.days_of_month.includes(Number(d.slice(8))); i++) d = addOffset(d, { days: 1 });
      if (windowEnd && d > windowEnd) continue;
      out.push({ ...base, status: d === today ? "due" : "upcoming", date: d, windowEnd, reason: `Free specialist check-up on the ${rule.days_of_month.map((x) => `${x}th`).join(" and ")} of each month` });
      continue;
    }

    // recurring (every N months): the latest occurrence that has started, and the next one
    if (rule.every) {
      const occ: string[] = [];
      for (let d = due, i = 0; i < 400 && (!until || d <= until); i++, d = addOffset(due, { months: rule.every.months * i })) occ.push(d);
      const uniq = [...new Set(occ)].filter((d) => !until || d <= until);
      const current = [...uniq].reverse().find((d) => d <= today) ?? null;
      const next = uniq.find((d) => d > today) ?? null;
      const lastDone = done.filter((c) => c.rule_id === rule.id).map((c) => c.done_on).sort().pop() ?? null;
      if (current) {
        const tolerance = Math.min(30, Math.round((rule.every.months * 30) / 2));
        const isDone = lastDone != null && daysBetween(current, lastDone) >= -tolerance;
        const end = addOffset(current, { days: Math.min(GRACE_DAYS, rule.every.months * 30 - 1) });
        if (isDone) out.push({ ...base, status: "done", date: current, doneOn: lastDone, windowEnd: end });
        else out.push({ ...base, status: today > end ? "overdue" : "due", date: current, windowEnd: end });
      }
      if (next) out.push({ ...base, status: "upcoming", date: next, windowEnd: null });
      continue;
    }

    // repeating checks timed from the last one done (monthly BP + sugar, HbA1c, yearly eye / foot)
    if (rule.due.anchor === "last_done") {
      const end = addOffset(due, { days: GRACE_DAYS });
      out.push({ ...base, status: today > end ? "overdue" : today >= due ? "due" : "upcoming", date: due, windowEnd: end, lastDone: anchor });
      continue;
    }

    // one-off item with a window
    const c = done.find((x) => x.rule_id === rule.id && x.occurrence === 1);
    const end = windowEnd ?? addOffset(due, { days: GRACE_DAYS });
    if (c) out.push({ ...base, status: "done", date: due, windowEnd: end, doneOn: c.done_on });
    else if (today > end) out.push({ ...base, status: "overdue", date: due, windowEnd: end });
    else out.push({ ...base, status: today >= due ? "due" : "upcoming", date: due, windowEnd: end });
  }
  return out;
}

const ORDER: Record<Status, number> = { overdue: 0, due: 1, waiting: 2, upcoming: 3, ongoing: 4, not_available: 5, done: 6 };

/** Overdue first (oldest first), then due, then upcoming by date. */
export function sortTimeline(events: CheckupEvent[]) {
  return [...events].sort((a, b) => ORDER[a.status] - ORDER[b.status] || (a.date ?? "9999").localeCompare(b.date ?? "9999") || a.name.localeCompare(b.name));
}
