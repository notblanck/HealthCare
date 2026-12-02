/**
 * Schemas for everything in data/. Every reference record carries where it
 * came from (source, source_url), when a person last checked it
 * (last_verified) and whether it is verified (PRD §4, guardrails 7 and 10).
 *
 * Self-contained (imports only zod) so scripts/check-data.mts can run it with
 * plain Node, outside Next.js.
 */
import { z } from "zod";

// ---------------------------------------------------------------- provenance
export const STATUS = ["verified", "needs_verification"] as const;

const Provenance = {
  source: z.string().min(10, "source must say where this came from"),
  source_url: z.url().nullable(),
  last_verified: z.iso.date().nullable(),
  status: z.enum(STATUS),
};

/** A verified record must have a link and a date; an unverified one may not have them yet. */
function sourced<T extends z.ZodRawShape>(shape: T) {
  return z.strictObject({ ...shape, ...Provenance }).superRefine((rec, ctx) => {
    const r = rec as { status: string; source_url: string | null; last_verified: string | null };
    if (r.status === "verified" && (!r.source_url || !r.last_verified)) {
      ctx.addIssue({ code: "custom", message: "verified records need source_url and last_verified" });
    }
  });
}

const id = z.string().regex(/^[a-z0-9_]+$/, "ids are lower_snake_case");
const isoDate = z.iso.date().nullable();
const signOff = { approved_by: z.string().nullable(), approved_on: isoDate };

// ---------------------------------------------------------------- schemes
export const FACTS = [
  "age_years",
  "persona",
  "pregnancy_weeks",
  "child_age_months",
  "rch_registered",
  "confirmed_condition",
  "household.cmchis_card",
  "household.pmjay_eligible",
  "household.bpl_income",
  "household.farmer_registered",
] as const;

export type MatchRule = { all: MatchRule[] } | { any: MatchRule[] } | { fact: (typeof FACTS)[number]; eq?: string | number | boolean; gte?: number; lt?: number };

export const MatchRule: z.ZodType<MatchRule> = z.lazy(() =>
  z.union([
    z.strictObject({ all: z.array(MatchRule).min(1) }),
    z.strictObject({ any: z.array(MatchRule).min(1) }),
    z.strictObject({ fact: z.enum(FACTS), eq: z.union([z.string(), z.number(), z.boolean()]).optional(), gte: z.number().optional(), lt: z.number().optional() }),
  ]),
);

const inr = z.number().int().positive();
const Benefit = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("cover"), max_inr_per_family_per_year: inr.nullable() }),
  z.strictObject({ type: z.literal("pension"), monthly_inr: inr.nullable() }),
  z.strictObject({ type: z.literal("service"), days_of_month: z.array(z.number().int().min(1).max(31)).optional(), facility: id.optional() }),
  z.strictObject({
    type: z.literal("staged"),
    total_inr: inr,
    includes: z.array(z.string()),
    stages: z
      .array(
        z.strictObject({
          n: z.number().int().positive(),
          kind: z.enum(["kit", "cash"]),
          inr,
          when: z.strictObject({ anchor: z.enum(["lmp", "delivery"]), months: z.number().int() }),
          label: z.string(),
        }),
      )
      .min(1),
  }),
  z.strictObject({ type: z.literal("cash_once"), amounts: z.array(z.strictObject({ key: z.string(), inr, label: z.string() })).min(1) }),
]);

export const PERSONAS = ["elder", "pregnant", "child", "other"] as const;

export const Scheme = sourced({
  id,
  name: z.string(),
  benefit_text: z.string(),
  where: z.string().nullable(),
  documents: z.array(z.string()).nullable(),
  groups: z.array(z.enum(PERSONAS)).min(1),
  sensitive: z.boolean().optional(),
  match: MatchRule,
  benefit: Benefit,
  never_combine_with: z.array(z.string()).optional(),
  official_url: z.url().nullable(),
});

export const SchemesFile = z.strictObject({ district: z.string(), copy_rule: z.string(), schemes: z.array(Scheme) });

// ---------------------------------------------------------------- facilities
export const Facility = sourced({
  id,
  name: z.string(),
  place: z.string(),
  kind: z.enum(["medical_college_hospital", "taluk_hospital", "non_taluk_hospital", "phc", "sub_centre"]),
  beds: z.number().int().positive().nullable(),
  emergency_24h: z.boolean().nullable(),
  services: z.array(z.string()),
  lat: z.number().min(2.5).max(38.5).nullable(),
  lng: z.number().min(63.5).max(99.5).nullable(),
  demo: z.boolean(),
  ncd_clinic_day: z.string().optional(),
  vaccination_day: z.string().optional(),
  parent_phc: id.optional(),
});

export const FacilitiesFile = z.strictObject({
  district: z.string(),
  emergency_numbers: sourced({ ambulance: z.string(), mother_child_transport: z.string() }),
  facilities: z.array(Facility),
});

// ---------------------------------------------------------------- schedules
const Offset = z.strictObject({
  anchor: z.string().regex(/^(dob|lmp|delivery|last_done|medicine_end|done:[a-z0-9_]+)$/),
  days: z.number().int().optional(),
  weeks: z.number().int().optional(),
  months: z.number().int().optional(),
  years: z.number().int().optional(),
});

export const ScheduleRule = sourced({
  id,
  name: z.string(),
  group: z.enum(["elder", "pregnancy", "child"]),
  kind: z.enum(["ncd_check", "lab", "screening", "refill", "anc", "pmsma", "vaccine", "supplement", "pnc", "growth"]),
  applies: z.record(z.string(), z.unknown()),
  due: Offset,
  window_end: Offset.nullable(),
  every: z.strictObject({ months: z.number().int().positive() }).nullable(),
  until: Offset.nullable(),
  tests: z.array(z.string()),
  items: z.array(id),
  content_available: z.boolean(),
  days_of_month: z.array(z.number().int().min(1).max(31)).optional(),
  daily_for_days: z.number().int().positive().nullable().optional(),
});

export const Vaccine = sourced({ id, name: z.string() });

export const SchedulesFile = z.strictObject({
  district: z.string(),
  ...signOff,
  excluded: z.array(z.strictObject({ item: z.string(), reason: z.string() })),
  rules: z.array(ScheduleRule),
  vaccines: z.array(Vaccine),
});

// ---------------------------------------------------------------- vital rules
export const SEVERITIES = ["emergency", "very_high", "urgent", "severe", "high", "moderate", "screen_positive", "overdue", "mild"] as const;

export type Cond =
  | { all: Cond[] }
  | { any: Cond[] }
  | { sys_gte: number }
  | { dia_gte: number }
  | { value_gt: number }
  | { value_gte: number }
  | { value_lt: number }
  | { days_gte: number }
  | { danger_signs_any: string[] };

export const Cond: z.ZodType<Cond> = z.lazy(() =>
  z.union([
    z.strictObject({ all: z.array(Cond).min(1) }),
    z.strictObject({ any: z.array(Cond).min(1) }),
    z.strictObject({ sys_gte: z.number() }),
    z.strictObject({ dia_gte: z.number() }),
    z.strictObject({ value_gt: z.number() }),
    z.strictObject({ value_gte: z.number() }),
    z.strictObject({ value_lt: z.number() }),
    z.strictObject({ days_gte: z.number() }),
    z.strictObject({ danger_signs_any: z.array(id).min(1) }),
  ]),
);

export const VitalRule = sourced({
  id,
  version: z.number().int().positive(),
  group: z.enum(["pregnant", "adult", "elder", "known_diabetic", "adult_not_diabetic", "child_6_59m", "known_diabetic_or_htn"]),
  reading: z.enum(["bp", "sugar_random", "hb", "muac", "none_in_days"]),
  when: Cond,
  severity: z.enum(SEVERITIES),
  flag_text: z.string(),
  action: z.strictObject({ code: id, owner: z.enum(["self", "caregiver", "worker"]), due_days: z.number().int().min(0), text: z.string() }),
  opens_danger_screen: z.boolean(),
  note: z.string().optional(),
  first_time_action: id.optional(),
  first_time_text: z.string().optional(),
  low_sugar_card: z.strictObject({ below: z.number(), content_available: z.boolean() }).optional(),
});

export const VitalRulesFile = z.strictObject({
  district: z.string(),
  ...signOff,
  severity_order: z.array(z.enum(SEVERITIES)),
  rules: z.array(VitalRule),
});

// ---------------------------------------------------------------- danger signs
export const DangerSignsFile = z.strictObject({
  district: z.string(),
  ...signOff,
  groups: z.array(sourced({ id: z.enum(["pregnancy", "elder", "child"]), signs: z.array(id).min(1) })),
  labels: z.record(id, z.string()),
  group_names: z.record(z.string(), z.string()),
});

// ---------------------------------------------------------------- drugs
export const FORMS = ["tablet", "capsule", "syrup", "drops", "inhaler", "ointment", "injection", "sachet", "gel"] as const;

export const Drug = sourced({
  id,
  generic: z.string(),
  strengths: z.array(z.string()).min(1),
  form: z.enum(FORMS),
  brand_aliases: z.array(z.string()),
  use: z.string(),
  free_at_govt: z.boolean().nullable(),
  jan_aushadhi_mrp: z.number().positive().nullable(),
  pregnancy_note: z.string().nullable(),
  sensitive: z.enum(["tb", "hiv", "mental_health"]).nullable(),
  reviewed_by: z.string().nullable(),
  reviewed_on: isoDate,
});

export const DrugsFile = z.strictObject({ district: z.string(), note: z.string(), drugs: z.array(Drug) });

// ---------------------------------------------------------------- demo users
const last4 = z.string().regex(/^\d{4}$/, "IDs are stored as the last 4 digits only (guardrail 14)");

/** A demo date relative to the member's own date of birth, LMP or expected delivery date. */
const DemoAt = z.strictObject({
  anchor: z.enum(["dob", "lmp", "edd"]),
  days: z.number().int().optional(),
  weeks: z.number().int().optional(),
  months: z.number().int().optional(),
});

export const DemoMember = z.strictObject({
  id,
  name: z.string(),
  sex: z.enum(["F", "M", "O"]),
  age_years: z.number().int().optional(),
  age_months: z.number().int().optional(),
  persona: z.enum(PERSONAS),
  pregnancy_weeks: z.number().int().min(1).max(42).optional(),
  obstetric: z.string().optional(),
  conditions_known: z.array(id).optional(),
  abha_last4: last4.optional(),
  rch_last4: last4.optional(),
  cmchis_last4: last4.optional(),
  note: z.string().optional(),
  prescriptions: z
    .array(z.strictObject({ days_ago: z.number().int().min(0).max(365), source: z.enum(["typed", "photo"]), text: z.string().min(1), missed: z.array(z.string()) }))
    .optional(),
  completions: z.array(z.strictObject({ rule: id, occurrence: z.number().int().min(1), at: DemoAt })).optional(),
  scheme_stages: z.array(z.strictObject({ scheme: id, stage: z.number().int().min(1), state: z.enum(["received", "pending"]), at: DemoAt })).optional(),
});

const triState = z.boolean().nullable();
export const DemoUsersFile = z.strictObject({
  district: z.string(),
  note: z.string(),
  areas: z.array(sourced({ id, sub_centre: id, phc: id, block: z.string() })),
  workers: z.array(sourced({ id, name: z.string(), kind: z.enum(["vhn", "asha", "mtm_nurse", "anganwadi"]), area: id, login: z.email(), sort: z.number().int() })),
  households: z.array(
    sourced({
      id,
      area: id,
      village: z.string(),
      login: z.email(),
      sort: z.number().int(),
      flags: z.strictObject({ cmchis_card: triState, pmjay_eligible: triState, bpl_income: triState, farmer_registered: triState }),
      members: z.array(DemoMember).min(1),
    }),
  ),
});

// ---------------------------------------------------------------- dictionaries
export const ShorthandFile = z.strictObject({
  entries: z.array(
    sourced({
      id,
      kind: z.enum(["frequency", "food", "duration", "form"]),
      patterns: z.array(z.string()).min(1),
      value: z.unknown(),
      pictogram: z.string().nullable(),
      label: z.string(),
      regex: z.boolean().optional(),
      schedulable: z.boolean().optional(),
      note: z.string().optional(),
    }),
  ),
});

export const DxFile = z.strictObject({
  line_prefixes: z.array(z.string()).min(1),
  entries: z.array(sourced({ id, patterns: z.array(z.string()).min(1), condition: id, sensitive: z.boolean() })),
  pregnancy_pattern: sourced({ regex: z.string() }),
});

export const ConditionMapFile = z.strictObject({
  conditions: z.record(id, z.strictObject({ sensitive: z.boolean(), name: z.string(), short: z.string(), medicines_for: z.string(), worker_label: z.string() })),
  entries: z.array(sourced({ drug: id, condition: id })),
});

export const FeaturesFile = z.strictObject({
  modules: z.record(id, z.strictObject({ enabled: z.boolean(), milestone: z.string(), title: z.string(), body: z.string() })),
});

/** Every data file and the schema it must match. Paths are relative to data/. */
export const FILES = {
  "thiruvallur/schemes.json": SchemesFile,
  "thiruvallur/facilities.json": FacilitiesFile,
  "thiruvallur/schedules.json": SchedulesFile,
  "thiruvallur/vital-rules.json": VitalRulesFile,
  "thiruvallur/danger-signs.json": DangerSignsFile,
  "thiruvallur/drugs.json": DrugsFile,
  "thiruvallur/demo-users.json": DemoUsersFile,
  "rx-shorthand.json": ShorthandFile,
  "dx-abbreviations.json": DxFile,
  "condition-map.json": ConditionMapFile,
  "features.json": FeaturesFile,
} as const;

export type DataFileName = keyof typeof FILES;
