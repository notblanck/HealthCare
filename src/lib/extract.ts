import { z } from "zod";

/** The review form of the original (Tiruppur) patient app's paper-prescription flow. */

const FORMS = ["tablet", "capsule", "syrup", "drops", "inhaler", "ointment", "injection", "sachet", "gel", "mouthwash"] as const;
const FOODS = ["before", "after", "with", "empty", "any"] as const;

const ReadingLine = z.object({
  name: z.string(),
  strength: z.string().nullable(),
  form: z.enum(FORMS),
  dose: z.string(),
  morning: z.number(),
  afternoon: z.number(),
  night: z.number(),
  sos: z.boolean(),
  food: z.enum(FOODS),
  days: z.number().nullable(),
  instructions: z.string().nullable(),
  uncertain: z.boolean(),
});

const Reading = z.object({
  readable: z.boolean(),
  doctor_name: z.string().nullable(),
  doctor_meta: z.string().nullable(),
  clinic_name: z.string().nullable(),
  issued_on: z.string().nullable(),
  diagnosis: z.string().nullable(),
  advice: z.string().nullable(),
  tests: z.array(z.string()),
  follow_up_on: z.string().nullable(),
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
