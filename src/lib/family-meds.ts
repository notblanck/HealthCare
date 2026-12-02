import "server-only";
import { createClient } from "./supabase/server";
import { addDays, diffDays, type DoseLog, type Item } from "./schedule";
import { drugs, conditionMap } from "@/data";
import type { LineView } from "@/components/rx/DecodedLine";

export type SavedItem = Item & { position: number; raw_line: string | null; drug_key: string | null; needs_review: boolean; confidence: number | null };
export type SavedRx = {
  id: string;
  patient_id: string;
  issued_on: string;
  created_at: string;
  source: string;
  raw_text: string | null;
  diagnosis_written: string | null;
  prescription_items: SavedItem[];
};
export type CondRow = { member_id: string; code: string; source: "written" | "from_medicine"; status: string; evidence: string; evidence_rx: string | null };
export type ActionRow = { id: string; member_id: string; code: string; text: string; owner: string; due_on: string; status: string };

/** Courses this long get a refill reminder 7 days before they run out (schedules.json → refill_7d). */
export const REFILL_MIN_DAYS = 28;
export const REFILL_NOTICE_DAYS = 7;

const drugById = new Map(drugs.drugs.map((d) => [d.id, d]));

/** Medicines, dose logs, conditions and open actions for a family (RLS hides sensitive rows from family logins). */
export async function loadFamilyMeds(memberIds: string[], today: string) {
  const supabase = await createClient();
  if (memberIds.length === 0) return { rx: [] as SavedRx[], logs: [] as DoseLog[], conditions: [] as CondRow[], actions: [] as ActionRow[] };
  const [rx, logs, conds, acts] = await Promise.all([
    supabase
      .from("prescriptions")
      .select("id, patient_id, issued_on, created_at, source, raw_text, diagnosis_written, prescription_items(*)")
      .in("patient_id", memberIds)
      .order("created_at", { ascending: false }),
    supabase.from("dose_logs").select("item_id, dose_on, slot, status").in("patient_id", memberIds).gte("dose_on", addDays(today, -35)),
    supabase.from("conditions").select("member_id, code, source, status, evidence, evidence_rx").in("member_id", memberIds),
    supabase.from("actions").select("id, member_id, code, text, owner, due_on, status").in("member_id", memberIds).eq("status", "open"),
  ]);
  const norm = (r: SavedRx): SavedRx => ({
    ...r,
    prescription_items: [...r.prescription_items]
      .sort((a, b) => a.position - b.position)
      .map((i) => ({ ...i, morning: Number(i.morning), afternoon: Number(i.afternoon), night: Number(i.night), confidence: i.confidence == null ? null : Number(i.confidence) })),
  });
  return {
    rx: ((rx.data ?? []) as SavedRx[]).map(norm),
    logs: (logs.data ?? []) as DoseLog[],
    conditions: (conds.data ?? []) as CondRow[],
    actions: (acts.data ?? []) as ActionRow[],
  };
}

/** Lines that can be scheduled (decoded and matched). */
export const schedulable = (r: SavedRx[]) => r.flatMap((x) => x.prescription_items).filter((i) => !i.needs_review) as Item[];

/** A prescription is current while any line is still running, or it was added in the last 30 days. */
export function isCurrent(r: SavedRx, today: string) {
  return r.prescription_items.some((i) => !i.needs_review && (i.end_on === null || i.end_on >= today)) || diffDays(r.issued_on, today) <= 30;
}

export function lineView(i: SavedItem, today: string): LineView {
  const d = i.drug_key ? drugById.get(i.drug_key) : undefined;
  const runsOut = i.end_on ? addDays(i.end_on, 1) : null;
  return {
    raw: i.raw_line ?? i.name,
    needsReview: i.needs_review,
    generic: i.needs_review ? null : i.name,
    strength: i.strength,
    form: i.form,
    dose: i.dose,
    use: i.purpose,
    morning: i.morning,
    noon: i.afternoon,
    night: i.night,
    sos: i.sos,
    food: i.food,
    days: i.days,
    freeAtGovt: d?.free_at_govt ?? null,
    pharmacistChecked: Boolean(d?.reviewed_by),
    dataStatus: d?.status ?? "needs_verification",
    daysLeft: i.end_on ? Math.max(0, diffDays(today, i.end_on) + 1) : null,
    runsOutOn: runsOut && runsOut > today ? runsOut : null,
  };
}

/** "Doctor's note" labels (written, confirmed) and "medicines for" phrases (suggested) for one prescription. */
export function conditionText(conds: CondRow[], rxId: string) {
  const mine = conds.filter((c) => c.evidence_rx === rxId && c.status !== "rejected");
  const written = mine.filter((c) => c.source === "written").map((c) => conditionMap.conditions[c.code]?.short ?? c.code);
  const forText = mine.filter((c) => c.source === "from_medicine").map((c) => conditionMap.conditions[c.code]?.medicines_for ?? c.code);
  return { written, forText };
}
