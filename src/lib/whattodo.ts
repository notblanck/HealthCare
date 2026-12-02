import { addDays, diffDays, dosesForDay, isLate, logIndex, logKey, type DoseLog, type Item } from "./schedule";
import { clock, dateDay } from "./format";

export type Todo = { key: string; memberId: string; kind: "review" | "late_dose" | "checkup" | "task" | "refill"; text: string; href: string; overdue?: boolean };

type RxLike = { id: string; patient_id: string; issued_on: string; prescription_items: (Item & { needs_review: boolean })[] };

const RANK: Record<Todo["kind"], number> = { review: 0, late_dose: 1, checkup: 2, task: 3, refill: 4 };

/**
 * Home's "What to do now" (PRD §3.5): the top three things for the family,
 * all from the family's own records. No medical advice is generated: each line
 * restates a reminder, a refill date or an open task.
 */
export function whatToDoNow(input: {
  members: { id: string; name: string }[];
  rx: RxLike[];
  logs: DoseLog[];
  actions: { id: string; member_id: string; text: string; owner: string }[];
  today: string;
  now: string;
  refillMinDays: number;
  refillNoticeDays: number;
  checkups?: { memberId: string; ruleId: string; name: string; status: string; windowEnd: string | null }[];
}): Todo[] {
  const { members, rx, logs, actions, today, now } = input;
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? "";
  const idx = logIndex(logs);
  const out: Todo[] = [];

  for (const r of rx) {
    if (diffDays(r.issued_on, today) > 30) continue;
    const n = r.prescription_items.filter((i) => i.needs_review).length;
    if (n) out.push({ key: `review-${r.id}`, memberId: r.patient_id, kind: "review", href: `/b/medicines?m=${r.patient_id}`, text: `${n} line${n === 1 ? "" : "s"} on ${name(r.patient_id)}’s prescription could not be read. Ask your pharmacist or VHN.` });
  }

  for (const m of members) {
    const items = rx.filter((r) => r.patient_id === m.id).flatMap((r) => r.prescription_items).filter((i) => !i.needs_review);
    const late = dosesForDay(items, today).find((d) => !idx.has(logKey(d.item.id, today, d.slot)) && isLate(d, now));
    if (late) out.push({ key: `late-${m.id}`, memberId: m.id, kind: "late_dose", href: `/b?m=${m.id}`, text: `${m.name}: ${late.item.name}, ${late.label.toLowerCase()}. Due since ${clock(late.time)}.` });
    for (const i of items) {
      if (!i.end_on || (i.days ?? 0) < input.refillMinDays) continue;
      const left = diffDays(today, i.end_on);
      if (left >= 0 && left < input.refillNoticeDays) {
        out.push({ key: `refill-${i.id}`, memberId: m.id, kind: "refill", href: `/b/medicines?m=${m.id}`, text: `${m.name}’s ${i.name} runs out on ${dateDay(addDays(i.end_on, 1))}. Get a refill before then.` });
      }
    }
  }

  for (const c of input.checkups ?? []) {
    if (c.status !== "overdue" && c.status !== "due") continue;
    const text = c.status === "overdue" ? `${name(c.memberId)}: ${c.name} is overdue${c.windowEnd ? `. It was due by ${dateDay(c.windowEnd)}.` : "."}` : `${name(c.memberId)}: ${c.name} is due now.`;
    out.push({ key: `checkup-${c.memberId}-${c.ruleId}`, memberId: c.memberId, kind: "checkup", href: `/b/checkups?m=${c.memberId}`, text, overdue: c.status === "overdue" });
  }

  for (const a of actions) {
    if (a.owner === "worker") continue;
    out.push({ key: `task-${a.id}`, memberId: a.member_id, kind: "task", href: `/b?m=${a.member_id}`, text: a.text });
  }

  const rank = (t: Todo) => RANK[t.kind] + (t.kind === "checkup" && !t.overdue ? 0.5 : 0);
  return out.sort((a, b) => rank(a) - rank(b)).slice(0, 3);
}
