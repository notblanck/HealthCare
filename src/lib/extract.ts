import { z } from "zod";

/** What the AI reads off a photo of a paper prescription. Reviewed by the patient before saving. */
export const ExtractedLine = z.object({
  name: z.string().describe("Medicine name as written, expanded to the generic name if a brand is recognisable, e.g. 'Paracetamol'"),
  strength: z.string().nullable().describe("e.g. '650 mg', '250 mg/5 ml'"),
  form: z.enum(["tablet", "capsule", "syrup", "drops", "inhaler", "ointment", "injection", "sachet", "gel", "mouthwash"]),
  dose: z.string().describe("Amount per intake, e.g. '1 tablet', '5 ml', '2 puffs'"),
  morning: z.number().min(0).max(4).describe("Units in the morning (first number of 1-0-1)"),
  afternoon: z.number().min(0).max(4).describe("Units in the afternoon (middle number)"),
  night: z.number().min(0).max(4).describe("Units at night (last number)"),
  sos: z.boolean().describe("True if written SOS / PRN / only when needed"),
  food: z.enum(["before", "after", "with", "empty", "any"]).describe("AC = before, PC = after, empty stomach, or any"),
  days: z.number().int().min(1).max(365).nullable().describe("Duration in days ('1 week' = 7, '1 month' = 30); null if continue / not written"),
  instructions: z.string().nullable(),
  uncertain: z.boolean().describe("True if any part of this line was hard to read"),
});

export const Extracted = z.object({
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
  items: z.array(ExtractedLine).max(15),
});

export type ExtractedRx = z.infer<typeof Extracted>;
export type ExtractedItem = z.infer<typeof ExtractedLine>;
