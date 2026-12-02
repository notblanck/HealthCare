/**
 * Prescription decoder: turns the text of a prescription (typed, or
 * transcribed from a photo) into medicines, using ONLY the reviewed
 * dictionaries in data/ (drugs, shorthand, Dx abbreviations, condition map).
 * No AI, no guessing (PRD guardrails 1, 2, 5, 6):
 *
 * - a line is "matched" only when the drug name matches the drug list with a
 *   similarity of at least 0.85, there is exactly one candidate, the strength
 *   (if written) is one the drug comes in, and the timing is schedulable;
 * - anything else is "needs_review": the raw line is shown with "Could not
 *   read clearly. Ask your pharmacist or VHN." and no drug is attached.
 *
 * Pure function of (text, dictionaries); unit-tested in tests/decode.test.ts.
 */
import type { z } from "zod";
import type { ConditionMapFile, DrugsFile, DxFile, ShorthandFile } from "@/data/schemas";

export type Drug = z.infer<typeof DrugsFile>["drugs"][number];
type ShortEntry = z.infer<typeof ShorthandFile>["entries"][number];
export type Dictionaries = {
  drugs: z.infer<typeof DrugsFile>;
  shorthand: z.infer<typeof ShorthandFile>;
  dx: z.infer<typeof DxFile>;
  conditionMap: z.infer<typeof ConditionMapFile>;
};

export const MIN_CONFIDENCE = 0.85;
export const NEEDS_REVIEW_TEXT = "Could not read clearly. Ask your pharmacist or VHN.";

export type Food = "before" | "after" | "with" | "empty" | "any";
export type Pattern = { morning: number; noon: number; night: number };

export type MedicineLine = {
  raw: string;
  status: "matched" | "needs_review";
  reasons: string[];
  confidence: number;
  drug: Drug | null;
  strength: string | null;
  form: string | null;
  dose: string;
  pattern: Pattern | null;
  sos: boolean;
  food: Food;
  days: number | null;
  frequencyLabel: string | null;
  foodLabel: string | null;
};

export type Condition = { code: string; source: "written" | "from_medicine"; evidence: string; sensitive: boolean };

export type Decoded = {
  medicines: MedicineLine[];
  diagnosis: { raw: string; conditions: string[]; pregnancy: { gravida: number; para: number; weeks: number | null } | null } | null;
  otherLines: string[];
  conditions: Condition[];
};

// ---------------------------------------------------------------- string similarity
function levenshtein(a: string, b: string) {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+ ]/g, " ").replace(/\s+/g, " ").trim();

export function similarity(a: string, b: string) {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return 0;
  return 1 - levenshtein(x, y) / Math.max(x.length, y.length);
}

// ---------------------------------------------------------------- helpers
const FRACTION: Record<string, number> = { "½": 0.5, "0.5": 0.5 };
const qty = (s: string) => FRACTION[s] ?? Number(s);
const firstNumber = (s: string) => {
  const m = /(\d+(?:\.\d+)?)/.exec(s.replace(/,/g, ""));
  return m ? Number(m[1]) : null;
};

function phraseTokens(entries: ShortEntry[]) {
  // multi-word, non-regex patterns ("after food") are replaced by a single token before splitting
  return entries
    .filter((e) => !e.regex)
    .flatMap((e) => e.patterns.filter((p) => p.includes(" ")).map((p) => ({ p, id: e.id })))
    .sort((a, b) => b.p.length - a.p.length);
}

function entryForToken(token: string, entries: ShortEntry[]): ShortEntry | null {
  const t = token.replace(/[.,;:]$/, "");
  const ph = /^§(\w+)§$/.exec(t);
  if (ph) return entries.find((e) => e.id === ph[1]) ?? null;
  for (const e of entries) {
    for (const p of e.patterns) {
      if (e.regex ? new RegExp(p, "i").test(t) : p.toLowerCase() === t.toLowerCase()) return e;
    }
  }
  return null;
}

// ---------------------------------------------------------------- the decoder
export function createDecoder(dict: Dictionaries) {
  const entries = dict.shorthand.entries;
  const phrases = phraseTokens(entries);
  const drugs = dict.drugs.drugs;
  const dxPrefixes = dict.dx.line_prefixes.map((p) => p.toLowerCase());

  function matchDrug(name: string, form: string | null, strengthNum: number | null) {
    // best similarity per drug, against its generic name, the generic's first word and its brand names
    const scored = drugs
      .map((d) => {
        const names = [d.generic, d.generic.split(/[\s(]/)[0], ...d.brand_aliases];
        return { d, score: Math.max(...names.map((n) => similarity(name, n))) };
      })
      .filter((x) => x.score >= 0.5)
      .sort((a, b) => b.score - a.score);
    if (scored.length === 0) return { drug: null, score: 0, reason: "medicine name not in the drug list" };
    const best = scored[0].score;
    let top = scored.filter((x) => x.score >= best - 0.05).map((x) => x.d);
    if (top.length > 1 && form) top = top.filter((d) => d.form === form).length ? top.filter((d) => d.form === form) : top;
    if (top.length > 1 && strengthNum != null) {
      const byStrength = top.filter((d) => d.strengths.some((s) => firstNumber(s) === strengthNum));
      if (byStrength.length) top = byStrength;
    }
    // no candidate names: listing them would amount to suggesting a guess (guardrail 2)
    if (top.length > 1) return { drug: null, score: best, reason: "could be more than one medicine" };
    return { drug: top[0], score: best, reason: best < MIN_CONFIDENCE ? "medicine name not clear" : null };
  }

  function decodeLine(raw: string): MedicineLine | null {
    let text = raw.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, "");
    for (const { p, id } of phrases) text = text.replace(new RegExp(p.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"), "gi"), ` §${id}§ `);
    text = text.replace(/([x×])\s+(\d)/gi, "$1$2").replace(/(\d)\s+(d|days?|wks?|weeks?|w|months?|mon|mo)\b/gi, "$1$2");
    const tokens = text.split(/\s+/).filter(Boolean);

    let form: string | null = null;
    let pattern: Pattern | null = null;
    let sos = false;
    let food: Food = "any";
    let days: number | null = null;
    let frequencyLabel: string | null = null;
    let foodLabel: string | null = null;
    let unschedulable: string | null = null;
    let strengthText: string | null = null;
    let strengthNum: number | null = null;
    let doseMl: string | null = null;
    const nameParts: string[] = [];
    const reasons: string[] = [];
    let medicineLike = false;

    for (const tok of tokens) {
      const e = entryForToken(tok, entries);
      if (e) {
        // food timing alone ("avoid tea on an empty stomach") does not make a line a medicine
        if (e.kind !== "food") medicineLike = true;
        if (e.kind === "form") form = e.value as string;
        else if (e.kind === "food") {
          food = e.value as Food;
          foodLabel = e.label;
        } else if (e.kind === "duration") {
          const n = Number(/(\d+)/.exec(tok)?.[1]);
          const unit = (e.value as { unit: string }).unit;
          days = unit === "weeks" ? n * 7 : unit === "months" ? n * 30 : n;
        } else if (e.kind === "frequency") {
          if (e.schedulable === false) unschedulable = e.label;
          else if ((e.value as { from_pattern?: boolean }).from_pattern) {
            const [m, a, n] = tok.split("-").map(qty);
            const p = { morning: m, noon: a, night: n };
            if (pattern && JSON.stringify(pattern) !== JSON.stringify(p)) reasons.push("two different timings written");
            pattern = p;
            frequencyLabel = frequencyLabel ?? "Morning – noon – night";
          } else if ((e.value as { sos?: boolean }).sos) {
            sos = true;
            frequencyLabel = e.label;
          } else {
            const v = e.value as Pattern;
            if (pattern && JSON.stringify(pattern) !== JSON.stringify(v)) reasons.push("two different timings written");
            pattern = pattern ?? v;
            frequencyLabel = e.label;
          }
        }
        continue;
      }
      const strength = /^(\d+(?:\.\d+)?)(mg|mcg|g|ml|iu|%)?$/i.exec(tok.replace(/[,]/g, ""));
      if (strength && !strengthText && nameParts.length) {
        if (strength[2]?.toLowerCase() === "ml") doseMl = `${strength[1]} ml`;
        else {
          strengthText = strength[2] ? `${strength[1]} ${strength[2].toLowerCase()}` : strength[1];
          strengthNum = Number(strength[1]);
        }
        continue;
      }
      // "2 puffs", "1 tab", "2 drops": a dose, not a strength (and puffs means an inhaler)
      const doseWord = /^(puffs?|drops?|tabs?|tablets?|caps?|capsules?|sachets?)$/i.exec(tok);
      if (doseWord && strengthText && !/[a-z]/i.test(strengthText)) {
        doseMl = `${strengthText} ${tok.toLowerCase()}`;
        if (/^puff/i.test(tok) && !form) form = "inhaler";
        if (/^drop/i.test(tok) && !form) form = "drops";
        strengthText = null;
        strengthNum = null;
        continue;
      }
      if (/^(mg|mcg|ml|iu)$/i.test(tok) && strengthText && !/[a-z]/i.test(strengthText)) {
        strengthText = `${strengthText} ${tok.toLowerCase()}`;
        continue;
      }
      nameParts.push(tok);
    }

    const name = nameParts.join(" ");
    const unreadable = raw.includes("[?]");
    const m = name ? matchDrug(name, form, strengthNum) : { drug: null, score: 0, reason: "no medicine name" };
    if (m.drug && m.score >= MIN_CONFIDENCE) medicineLike = true;
    if (!medicineLike) return null;

    if (unreadable) reasons.push("part of the line could not be read");
    if (m.reason) reasons.push(m.reason);
    const drug = m.drug && m.score >= MIN_CONFIDENCE ? m.drug : null;
    if (drug && strengthNum != null && !drug.strengths.some((s) => firstNumber(s) === strengthNum)) reasons.push(`strength ${strengthText} not recognised for ${drug.generic}`);
    if (drug && form && drug.form !== form) reasons.push(`written as ${form}, listed as ${drug.form}`);
    if (unschedulable) reasons.push(`"${unschedulable}" cannot be set as morning / noon / night reminders`);
    if (!pattern && !sos && !unschedulable) reasons.push("when to take it is not written");

    const confidence = Math.round((unreadable ? 0 : m.score) * 100) / 100;
    const ok = reasons.length === 0 && drug != null && confidence >= MIN_CONFIDENCE;
    const unit = (drug?.form ?? form) === "capsule" ? "capsule" : (drug?.form ?? form) === "tablet" ? "tablet" : null;
    return {
      raw: raw.trim(),
      status: ok ? "matched" : "needs_review",
      reasons,
      confidence,
      drug: ok ? drug : null,
      strength: ok ? (drug!.strengths.find((s) => firstNumber(s) === strengthNum) ?? strengthText) : null,
      form: drug?.form ?? form,
      dose: doseMl ?? (unit ? `1 ${unit}` : "As written"),
      pattern,
      sos,
      food,
      days,
      frequencyLabel,
      foodLabel,
    };
  }

  function decodeDiagnosis(line: string) {
    const body = line.replace(new RegExp(`^\\s*(?:${dict.dx.line_prefixes.map((p) => p.replace(/[/]/g, "\\/")).join("|")})\\s*[:.-]?\\s*`, "i"), "");
    const conditions: string[] = [];
    for (const e of dict.dx.entries) {
      if (e.patterns.some((p) => new RegExp(`(^|[^a-z])${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`, "i").test(body))) {
        if (!conditions.includes(e.condition)) conditions.push(e.condition);
      }
    }
    const pm = new RegExp(dict.dx.pregnancy_pattern.regex, "i").exec(body);
    const pregnancy = pm ? { gravida: Number(pm[1]), para: Number(pm[2]), weeks: pm[3] ? Number(pm[3]) : null } : null;
    return { raw: line.trim(), conditions, pregnancy };
  }

  return function decode(text: string): Decoded {
    const medicines: MedicineLine[] = [];
    const otherLines: string[] = [];
    let diagnosis: Decoded["diagnosis"] = null;
    for (const line of text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
      const lower = line.toLowerCase();
      if (dxPrefixes.some((p) => lower.startsWith(p.toLowerCase()) && /^[\s:./-]/.test(lower.slice(p.length) || " "))) {
        const d = decodeDiagnosis(line);
        diagnosis = diagnosis ? { raw: `${diagnosis.raw}\n${d.raw}`, conditions: [...new Set([...diagnosis.conditions, ...d.conditions])], pregnancy: diagnosis.pregnancy ?? d.pregnancy } : d;
        continue;
      }
      const med = decodeLine(line);
      if (med) medicines.push(med);
      else otherLines.push(line);
    }

    // conditions: written by the doctor, or suggested by a matched medicine (never from symptoms or free text)
    const conditions: Condition[] = [];
    const sensitiveCode = (code: string) => dict.conditionMap.conditions[code]?.sensitive ?? false;
    for (const code of diagnosis?.conditions ?? []) {
      const dxSensitive = dict.dx.entries.some((e) => e.condition === code && e.sensitive);
      conditions.push({ code, source: "written", evidence: diagnosis!.raw, sensitive: dxSensitive || sensitiveCode(code) });
    }
    for (const med of medicines) {
      if (med.status !== "matched" || !med.drug) continue;
      for (const e of dict.conditionMap.entries.filter((x) => x.drug === med.drug!.id)) {
        if (conditions.some((c) => c.code === e.condition)) continue;
        conditions.push({ code: e.condition, source: "from_medicine", evidence: med.drug.generic, sensitive: sensitiveCode(e.condition) });
      }
    }
    return { medicines, diagnosis, otherLines, conditions };
  };
}

/** A medicine line is private when its drug, or a condition it implies, is sensitive (TB, HIV, mental health). */
export function isSensitive(med: MedicineLine, dict: Pick<Dictionaries, "conditionMap">) {
  if (!med.drug) return false;
  if (med.drug.sensitive) return true;
  return dict.conditionMap.entries.some((e) => e.drug === med.drug!.id && dict.conditionMap.conditions[e.condition]?.sensitive);
}
