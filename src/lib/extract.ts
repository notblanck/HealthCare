import { z } from "zod";

const FORMS = ["tablet", "capsule", "syrup", "drops", "inhaler", "ointment", "injection", "sachet", "gel", "mouthwash"] as const;
const FOODS = ["before", "after", "with", "empty", "any"] as const;

/**
 * What the vision model is asked to return. Deliberately plain (no numeric
 * bounds or array limits): Gemini rejects schemas with many constraints.
 * Limits are applied afterwards by normaliseReading().
 */
const ReadingLine = z.object({
  name: z.string().describe("Medicine name as written; the generic name if printed, e.g. 'Paracetamol'"),
  strength: z.string().nullable().describe("e.g. '650 mg', '250 mg/5 ml'"),
  form: z.enum(FORMS),
  dose: z.string().describe("Amount per intake, e.g. '1 tablet', '5 ml', '2 puffs'"),
  morning: z.number().describe("Units in the morning (first number of 1-0-1)"),
  afternoon: z.number().describe("Units in the afternoon (middle number)"),
  night: z.number().describe("Units at night (last number)"),
  sos: z.boolean().describe("True if SOS / PRN / only when needed"),
  food: z.enum(FOODS).describe("AC = before, PC = after"),
  days: z.number().nullable().describe("Duration in days; null if continue / not written"),
  instructions: z.string().nullable(),
  uncertain: z.boolean().describe("True if any part of this line was hard to read"),
});

export const Reading = z.object({
  readable: z.boolean().describe("False if the image is not a prescription or is unreadable"),
  doctor_name: z.string().nullable(),
  doctor_meta: z.string().nullable().describe("Qualification and registration number if printed"),
  clinic_name: z.string().nullable(),
  issued_on: z.string().nullable().describe("YYYY-MM-DD"),
  diagnosis: z.string().nullable(),
  advice: z.string().nullable(),
  tests: z.array(z.string()),
  follow_up_on: z.string().nullable().describe("YYYY-MM-DD; compute from 'review after N days' using issued_on"),
  follow_up_note: z.string().nullable(),
  items: z.array(ReadingLine),
});

/** The validated shape the patient reviews and saves. */
export const ExtractedLine = ReadingLine.extend({
  name: z.string().min(1).max(80),
  morning: z.number().min(0).max(4),
  afternoon: z.number().min(0).max(4),
  night: z.number().min(0).max(4),
  days: z.number().int().min(1).max(365).nullable(),
});
export const Extracted = Reading.extend({ items: z.array(ExtractedLine).max(15) });

export type ExtractedRx = z.infer<typeof Extracted>;
export type ExtractedItem = z.infer<typeof ExtractedLine>;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const qty = (n: number) => Math.min(4, Math.max(0, Math.round(n * 2) / 2 || 0));

/** Applies the limits the model was not asked to enforce. */
export function normaliseReading(r: z.infer<typeof Reading>): ExtractedRx {
  return {
    ...r,
    issued_on: r.issued_on && ISO.test(r.issued_on) ? r.issued_on : null,
    follow_up_on: r.follow_up_on && ISO.test(r.follow_up_on) ? r.follow_up_on : null,
    tests: r.tests.slice(0, 10).map((t) => t.slice(0, 80)),
    items: r.items
      .filter((l) => l.name.trim())
      .slice(0, 15)
      .map((l) => ({
        ...l,
        name: l.name.trim().slice(0, 80),
        morning: qty(l.morning),
        afternoon: qty(l.afternoon),
        night: qty(l.night),
        days: l.days == null || !Number.isFinite(l.days) ? null : Math.min(365, Math.max(1, Math.round(l.days))),
        sos: l.sos || qty(l.morning) + qty(l.afternoon) + qty(l.night) === 0,
      })),
  };
}
