/**
 * Turns prescription lines into a patient's day: what to take, when, how much,
 * on which day of the course, and until when. Pure functions, no I/O, so the
 * same logic drives the Today screen, the prescription page and the calendar
 * export (and is unit-tested in tests/schedule.test.ts).
 *
 * Dates are ISO "YYYY-MM-DD" strings in India time; times are "HH:MM".
 */

export type Slot = "morning" | "afternoon" | "night";
export type Food = "before" | "after" | "with" | "empty" | "any";
export const SLOTS: Slot[] = ["morning", "afternoon", "night"];

export type Item = {
  id: string;
  name: string;
  strength: string | null;
  form: string;
  dose: string;
  morning: number;
  afternoon: number;
  night: number;
  sos: boolean;
  food: Food;
  start_on: string;
  days: number | null;
  end_on: string | null;
  instructions: string | null;
  purpose: string | null;
};

export type DoseLog = { item_id: string; dose_on: string; slot: Slot | "sos"; status: "taken" | "skipped" };

export type Dose = { item: Item; slot: Slot; qty: number; time: string; label: string };

// ---------------------------------------------------------------- dates
const TZ = "Asia/Kolkata";
export const istToday = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: TZ });
export const istNow = (d = new Date()) => d.toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });

const toUTC = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
export function addDays(iso: string, n: number) {
  return new Date(toUTC(iso) + n * 86_400_000).toISOString().slice(0, 10);
}
/** b - a, in days */
export function diffDays(a: string, b: string) {
  return Math.round((toUTC(b) - toUTC(a)) / 86_400_000);
}

// ---------------------------------------------------------------- one line
const MEALS: Record<Slot, string> = { morning: "breakfast", afternoon: "lunch", night: "dinner" };

/** Suggested clock time for a slot, shifted for food timing. Meals at 8:00, 13:00, 20:00. */
export function slotTime(slot: Slot, food: Food): string {
  const t: Record<Food, Record<Slot, string>> = {
    before: { morning: "07:30", afternoon: "12:30", night: "19:30" },
    after: { morning: "08:30", afternoon: "13:30", night: "20:30" },
    with: { morning: "08:00", afternoon: "13:00", night: "20:00" },
    empty: { morning: "06:30", afternoon: "11:00", night: "22:00" },
    any: { morning: "08:00", afternoon: "13:00", night: "21:00" },
  };
  return t[food][slot];
}

export function slotLabel(slot: Slot, food: Food): string {
  switch (food) {
    case "before":
      return `Before ${MEALS[slot]}`;
    case "after":
      return `After ${MEALS[slot]}`;
    case "with":
      return `With ${MEALS[slot]}`;
    case "empty":
      return slot === "morning" ? "On waking, empty stomach" : slot === "night" ? "At bedtime, empty stomach" : "Empty stomach";
    default:
      return slot === "morning" ? "Morning" : slot === "afternoon" ? "Afternoon" : "Night";
  }
}

export const FOOD_LABEL: Record<Food, string> = {
  before: "Before food",
  after: "After food",
  with: "With food",
  empty: "Empty stomach",
  any: "Any time",
};

const frac = (n: number) => (n === 0.5 ? "½" : Number.isInteger(n) ? String(n) : String(n).replace(".5", "½"));

/** Indian prescription shorthand: morning-afternoon-night, e.g. "1-0-1". */
export function pattern(it: Pick<Item, "morning" | "afternoon" | "night">) {
  return `${frac(Number(it.morning))}-${frac(Number(it.afternoon))}-${frac(Number(it.night))}`;
}

export const perDay = (it: Pick<Item, "morning" | "afternoon" | "night">) => Number(it.morning) + Number(it.afternoon) + Number(it.night);

/** "How much" for one intake: the dose text, multiplied when the slot asks for more than one. */
export function qtyLabel(it: Pick<Item, "dose">, qty: number) {
  if (qty === 1) return it.dose;
  const m = /^1\s+(\w+?)s?\b(.*)$/.exec(it.dose);
  if (m) return `${frac(qty)} ${m[1]}${qty > 1 ? "s" : ""}${m[2]}`;
  return `${frac(qty)} × ${it.dose}`;
}

/** Plain-English frequency: "Twice a day", "Once a day at night", "Only when needed". */
export function frequency(it: Pick<Item, "morning" | "afternoon" | "night" | "sos">) {
  const n = [it.morning, it.afternoon, it.night].filter((q) => Number(q) > 0).length;
  if (n === 0) return it.sos ? "Only when needed" : "—";
  const base = n === 1 ? "Once a day" : n === 2 ? "Twice a day" : "Three times a day";
  return it.sos ? `${base}, and when needed` : base;
}

export function isActiveOn(it: Pick<Item, "start_on" | "end_on">, day: string) {
  return day >= it.start_on && (it.end_on === null || day <= it.end_on);
}

export type Course =
  | { state: "upcoming"; startsIn: number }
  | { state: "active"; day: number; of: number | null; left: number | null }
  | { state: "done"; endedDaysAgo: number };

/** Where a line is in its course on a given day. `left` counts today. */
export function course(it: Pick<Item, "start_on" | "end_on" | "days">, day: string): Course {
  if (day < it.start_on) return { state: "upcoming", startsIn: diffDays(day, it.start_on) };
  if (it.end_on !== null && day > it.end_on) return { state: "done", endedDaysAgo: diffDays(it.end_on, day) };
  return {
    state: "active",
    day: diffDays(it.start_on, day) + 1,
    of: it.days,
    left: it.end_on === null ? null : diffDays(day, it.end_on) + 1,
  };
}

// ---------------------------------------------------------------- a whole day
export function dosesForDay(items: Item[], day: string): Dose[] {
  const out: Dose[] = [];
  for (const item of items) {
    if (!isActiveOn(item, day)) continue;
    for (const slot of SLOTS) {
      const qty = Number(item[slot]);
      if (qty > 0) out.push({ item, slot, qty, time: slotTime(slot, item.food), label: slotLabel(slot, item.food) });
    }
  }
  return out.sort((a, b) => a.time.localeCompare(b.time) || a.item.name.localeCompare(b.item.name));
}

export const logKey = (itemId: string, day: string, slot: string) => `${itemId}|${day}|${slot}`;

export function logIndex(logs: DoseLog[]) {
  return new Map(logs.map((l) => [logKey(l.item_id, l.dose_on, l.slot), l.status] as const));
}

/** Groups a day's doses into the three times of day, in order, for the timeline. */
export function bySlot(doses: Dose[]) {
  return SLOTS.map((slot) => ({ slot, doses: doses.filter((d) => d.slot === slot) })).filter((g) => g.doses.length > 0);
}

/**
 * The dose to show as "next": the earliest one not yet logged whose time has
 * not passed by more than 2 hours. Falls back to the earliest unlogged dose.
 */
export function nextDose(doses: Dose[], logs: Map<string, string>, day: string, now: string): Dose | null {
  const open = doses.filter((d) => !logs.has(logKey(d.item.id, day, d.slot)));
  if (open.length === 0) return null;
  const nowMin = toMin(now);
  return open.find((d) => toMin(d.time) >= nowMin - 120) ?? open[0];
}

const toMin = (hm: string) => {
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + m;
};

export function isLate(d: Dose, now: string) {
  return toMin(now) > toMin(d.time) + 60;
}

/** Share of scheduled doses logged as taken, from `from` to `to` inclusive (SOS doses excluded). */
export function adherence(items: Item[], logs: DoseLog[], from: string, to: string) {
  const idx = logIndex(logs);
  let due = 0;
  let taken = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    for (const dose of dosesForDay(items, d)) {
      due += 1;
      if (idx.get(logKey(dose.item.id, d, dose.slot)) === "taken") taken += 1;
    }
  }
  return { due, taken, pct: due === 0 ? null : Math.round((taken / due) * 100) };
}

/** Consecutive fully-taken days ending yesterday (or today, if today is complete). */
export function streak(items: Item[], logs: DoseLog[], today: string, maxDays = 60) {
  const idx = logIndex(logs);
  const complete = (d: string) => {
    const doses = dosesForDay(items, d);
    return doses.length > 0 && doses.every((x) => idx.get(logKey(x.item.id, d, x.slot)) === "taken");
  };
  let n = complete(today) ? 1 : 0;
  for (let i = 1; i <= maxDays; i++) {
    const d = addDays(today, -i);
    if (dosesForDay(items, d).length === 0) break;
    if (!complete(d)) break;
    n += 1;
  }
  return n;
}

// ---------------------------------------------------------------- follow-up
export type FollowUp = { kind: "overdue" | "today" | "tomorrow" | "soon" | "later"; days: number };

export function followUp(on: string | null, today: string): FollowUp | null {
  if (!on) return null;
  const days = diffDays(today, on);
  if (days < 0) return { kind: "overdue", days: -days };
  if (days === 0) return { kind: "today", days: 0 };
  if (days === 1) return { kind: "tomorrow", days: 1 };
  return { kind: days <= 7 ? "soon" : "later", days };
}

/** The date the last medicine of a prescription ends (null if any line continues). */
export function courseEnd(items: Pick<Item, "end_on">[]) {
  if (items.some((i) => i.end_on === null)) return null;
  return items.reduce<string | null>((m, i) => (m === null || (i.end_on as string) > m ? i.end_on : m), null);
}
