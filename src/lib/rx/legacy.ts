import type { ExtractedRx } from "../extract";
import type { Decoded } from "./decode";

/**
 * Maps a decoded prescription into the review form of the original Tiruppur
 * patient app. Matched lines are pre-filled from the drug list; lines that
 * could not be decoded are passed through as written and marked uncertain, so
 * the patient sees exactly what was on the paper (no guessed drug).
 */
export function decodedToReviewForm(d: Decoded): ExtractedRx {
  return {
    readable: d.medicines.length > 0,
    doctor_name: null,
    doctor_meta: null,
    clinic_name: null,
    issued_on: null,
    diagnosis: d.diagnosis?.raw.replace(/^\s*\w+\s*[:.-]\s*/, "").slice(0, 200) ?? null,
    advice: d.otherLines.join(" ").slice(0, 600) || null,
    tests: [],
    follow_up_on: null,
    follow_up_note: null,
    items: d.medicines.slice(0, 15).map((m) =>
      m.status === "matched" && m.drug
        ? {
            name: m.drug.generic,
            strength: m.strength,
            form: m.drug.form,
            dose: m.dose === "As written" ? "1 dose" : m.dose,
            morning: m.pattern?.morning ?? 0,
            afternoon: m.pattern?.noon ?? 0,
            night: m.pattern?.night ?? 0,
            sos: m.sos,
            food: m.food,
            days: m.days,
            instructions: null,
            uncertain: false,
          }
        : {
            name: m.raw.slice(0, 80),
            strength: null,
            form: "tablet",
            dose: m.dose === "As written" ? "1 dose" : m.dose,
            morning: m.pattern?.morning ?? 0,
            afternoon: m.pattern?.noon ?? 0,
            night: m.pattern?.night ?? 0,
            sos: m.sos || !m.pattern,
            food: m.food,
            days: m.days,
            instructions: "Could not read clearly. Ask your pharmacist.",
            uncertain: true,
          },
    ),
  };
}
