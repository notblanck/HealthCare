import { addDays, diffDays, dosesForDay, isLate, logIndex, logKey, type DoseLog, type Item } from "./schedule";
import { clock, dateDay } from "./format";

export type Todo = { key: string; memberId: string; kind: "review" | "late_dose" | "task" | "refill"; text: string; href: string };

type RxLike = { id: string; patient_id: string; issued_on: string; prescription_items: (Item & { needs_review: boolean })[] };

const RANK: Record<Todo["kind"], number> = { review: 0, late_dose: 1, task: 2, refill: 3 };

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

  for (const a of actions) {
    if (a.owner === "worker") continue;
    out.push({ key: `task-${a.id}`, memberId: a.member_id, kind: "task", href: `/b?m=${a.member_id}`, text: a.text });
  }

  return out.sort((a, b) => RANK[a.kind] - RANK[b.kind]).slice(0, 3);
}
