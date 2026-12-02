import "server-only";
import { createClient } from "./supabase/server";
import { schedules } from "@/data";
import { memberCheckups, sortTimeline, type CheckupEvent, type Completion } from "./checkups/schedule";
import { monthsBetween, pregnancyWeeks, type Member } from "./members";
import type { Facts } from "./schemes/match";

type Flags = Facts["household"];
export type Stage = { member_id: string; scheme_id: string; stage: number; status: "received" | "pending"; status_on: string | null; expected_on: string | null };
type Cond = { member_id: string; code: string; status: string; source: string };

/** The demo's test member exists only for the sensitive-condition check and never appears on family screens. */
export const visibleMembers = (ms: Member[]) => ms.filter((m) => !m.name.startsWith("Test-"));

export async function loadFamilyRecords(memberIds: string[]) {
  const supabase = await createClient();
  const [c, s, k] = await Promise.all([
    supabase.from("schedule_completions").select("member_id, rule_id, occurrence, done_on").in("member_id", memberIds),
    supabase.from("scheme_stages").select("member_id, scheme_id, stage, status, status_on, expected_on").in("member_id", memberIds).order("stage"),
    supabase.from("conditions").select("member_id, code, status, source").in("member_id", memberIds),
  ]);
  return {
    completions: (c.data ?? []) as (Completion & { member_id: string })[],
    stages: (s.data ?? []) as Stage[],
    conditions: (k.data ?? []) as Cond[],
  };
}

/** Only confirmed conditions (written by a doctor, or confirmed by a worker) count (guardrail 20). */
export const confirmedFor = (conds: Cond[], memberId: string) => conds.filter((c) => c.member_id === memberId && c.status === "confirmed").map((c) => c.code);
export const suggestedFor = (conds: Cond[], memberId: string) => conds.filter((c) => c.member_id === memberId && c.status === "suggested").map((c) => c.code);

export function schemeFacts(m: Member, flags: Flags, conds: Cond[], today: string): Facts {
  const months = m.dob ? monthsBetween(m.dob, today) : null;
  return {
    age_years: months == null ? Number(today.slice(0, 4)) - m.birth_year : Math.floor(months / 12),
    persona: m.persona,
    pregnancy_weeks: m.persona === "pregnant" ? pregnancyWeeks(m.lmp_date, today) : null,
    child_age_months: months != null && months < 216 ? months : null,
    rch_registered: Boolean(m.rch_last4),
    confirmed_conditions: confirmedFor(conds, m.id),
    household: flags,
  };
}

const ruleName = (id: string) => schedules.rules.find((r) => r.id === id)?.name ?? id;
const vaccineName = (id: string) => schedules.vaccines.find((v) => v.id === id)?.name ?? id;

export function familyTimeline(members: Member[], completions: (Completion & { member_id: string })[], conds: Cond[], today: string): CheckupEvent[] {
  return sortTimeline(
    members.flatMap((m) =>
      memberCheckups(
        schedules.rules,
        { id: m.id, persona: m.persona, dob: m.dob, lmp_date: m.lmp_date, edd: m.edd, confirmedConditions: confirmedFor(conds, m.id) },
        completions.filter((c) => c.member_id === m.id),
        today,
        ruleName,
        vaccineName,
      ),
    ),
  );
}
