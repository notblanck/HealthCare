/**
 * Scheme matching (PRD §4.1, guardrail 8). Rules come from
 * data/thiruvallur/schemes.json and are evaluated with three values:
 *
 *   yes      → "You may be eligible. Your VHN or PHC will confirm."
 *   unknown  → a fact we don't have yet (e.g. whether the family has a CMCHIS
 *              card) → "Ask your VHN", never counted as a match
 *   no       → not shown
 *
 * Only CONFIRMED conditions count (guardrail 20). Schemes are never added up.
 * Pure: unit-tested in tests/schemes.test.ts.
 */
import type { z } from "zod";
import type { MatchRule, SchemesFile } from "@/data/schemas";

export type Scheme = z.infer<typeof SchemesFile>["schemes"][number];
type Tri = "yes" | "no" | "unknown";

export type Facts = {
  age_years: number | null;
  persona: "elder" | "pregnant" | "child" | "other" | null;
  pregnancy_weeks: number | null;
  child_age_months: number | null;
  rch_registered: boolean;
  confirmed_conditions: string[];
  household: { cmchis_card: boolean | null; pmjay_eligible: boolean | null; bpl_income: boolean | null; farmer_registered: boolean | null };
};

export const UNKNOWN_FACT_TEXT: Record<string, string> = {
  "household.cmchis_card": "whether your family has a CMCHIS card",
  "household.pmjay_eligible": "whether your family is on the PM-JAY list",
  "household.bpl_income": "your family's income",
  "household.farmer_registered": "whether someone in the family is a registered farmer or farm worker",
  age_years: "the date of birth",
  pregnancy_weeks: "how many weeks pregnant",
  child_age_months: "the child's date of birth",
};

function fact(f: Facts, name: string): unknown {
  if (name.startsWith("household.")) return f.household[name.slice(10) as keyof Facts["household"]];
  if (name === "confirmed_condition") return f.confirmed_conditions;
  return (f as unknown as Record<string, unknown>)[name];
}

function evaluate(rule: MatchRule, f: Facts, unknowns: Set<string>): Tri {
  if ("all" in rule) {
    const r = rule.all.map((x) => evaluate(x, f, unknowns));
    return r.includes("no") ? "no" : r.includes("unknown") ? "unknown" : "yes";
  }
  if ("any" in rule) {
    const r = rule.any.map((x) => evaluate(x, f, unknowns));
    return r.includes("yes") ? "yes" : r.includes("unknown") ? "unknown" : "no";
  }
  const v = fact(f, rule.fact);
  if (rule.fact === "confirmed_condition") return (v as string[]).includes(String(rule.eq)) ? "yes" : "no";
  if (v === null || v === undefined) {
    unknowns.add(rule.fact);
    return "unknown";
  }
  if (rule.eq !== undefined && v !== rule.eq) return "no";
  if (rule.gte !== undefined && !((v as number) >= rule.gte)) return "no";
  if (rule.lt !== undefined && !((v as number) < rule.lt)) return "no";
  return "yes";
}

export type SchemeMatch = { scheme: Scheme; result: "may_be_eligible" | "ask_vhn"; unknownFacts: string[] };

/**
 * Matches for one family member. `includeSensitive` is false on every family
 * screen (guardrail 22): a scheme like NTEP would reveal a TB diagnosis.
 */
export function matchSchemes(schemes: Scheme[], f: Facts, opts: { includeSensitive: boolean }): SchemeMatch[] {
  const out: SchemeMatch[] = [];
  for (const s of schemes) {
    if (s.sensitive && !opts.includeSensitive) continue;
    if (f.persona && !s.groups.includes(f.persona)) continue;
    const unknowns = new Set<string>();
    const r = evaluate(s.match, f, unknowns);
    if (r === "yes") out.push({ scheme: s, result: "may_be_eligible", unknownFacts: [] });
    else if (r === "unknown") out.push({ scheme: s, result: "ask_vhn", unknownFacts: [...unknowns] });
  }
  return out;
}
