import { conditionMap } from "@/data";
import { isSensitive, type Decoded } from "./decode";
import { DICT } from "./server";

/** What the phone is shown before saving: plain data, no functions, no full drug list. */
export type PreviewLine = {
  raw: string;
  status: "matched" | "needs_review";
  reasons: string[];
  confidence: number;
  generic: string | null;
  strength: string | null;
  form: string | null;
  dose: string;
  use: string | null;
  morning: number;
  noon: number;
  night: number;
  sos: boolean;
  food: "before" | "after" | "with" | "empty" | "any";
  days: number | null;
  freeAtGovt: boolean | null;
  pharmacistChecked: boolean;
  dataStatus: "verified" | "needs_verification";
  sensitive: boolean;
};

export type Preview = {
  lines: PreviewLine[];
  diagnosis: { raw: string; labels: string[]; pregnancy: string | null } | null;
  medicinesFor: string[];
  otherLines: string[];
  hasSensitive: boolean;
};

export function toPreview(d: Decoded): Preview {
  const lines: PreviewLine[] = d.medicines.map((m) => ({
    raw: m.raw,
    status: m.status,
    reasons: m.reasons,
    confidence: m.confidence,
    generic: m.drug?.generic ?? null,
    strength: m.strength,
    form: m.form,
    dose: m.dose,
    use: m.drug?.use ?? null,
    morning: m.pattern?.morning ?? 0,
    noon: m.pattern?.noon ?? 0,
    night: m.pattern?.night ?? 0,
    sos: m.sos,
    food: m.food,
    days: m.days,
    freeAtGovt: m.drug?.free_at_govt ?? null,
    pharmacistChecked: Boolean(m.drug?.reviewed_by),
    dataStatus: m.drug?.status ?? "needs_verification",
    sensitive: isSensitive(m, DICT),
  }));
  const label = (code: string) => conditionMap.conditions[code];
  const written = d.conditions.filter((c) => c.source === "written" && !c.sensitive);
  const preg = d.diagnosis?.pregnancy;
  return {
    lines,
    diagnosis: d.diagnosis
      ? {
          raw: d.diagnosis.raw,
          labels: written.map((c) => label(c.code)?.short ?? c.code),
          pregnancy: preg ? `Pregnant (G${preg.gravida}P${preg.para}${preg.weeks ? `, ${preg.weeks} weeks` : ""})` : null,
        }
      : null,
    // beneficiaries see only "medicines for…", never a diagnosis label (PRD §3.5 level 2)
    medicinesFor: d.conditions.filter((c) => c.source === "from_medicine" && !c.sensitive).map((c) => label(c.code)?.medicines_for ?? c.code),
    otherLines: d.otherLines,
    hasSensitive: lines.some((l) => l.sensitive) || d.conditions.some((c) => c.sensitive),
  };
}
