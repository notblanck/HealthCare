import { describe, expect, it } from "vitest";
import { createDecoder, isSensitive, similarity } from "@/lib/rx/decode";
import { conditionMap, drugs, dxAbbreviations, shorthand } from "@/data";

const dict = { drugs, shorthand, dx: dxAbbreviations, conditionMap };
const decode = createDecoder(dict);

// PRD §7 acceptance sample
const SAMPLE = `Tab Metformin 500 1-0-1 A/F x30d
Tab Amlodipine 5 1-0-0 x30d
Tab Atorvastatin 10 0-0-1 x30d`;

describe("prescription decoder", () => {
  it("decodes the PRD sample into 3 matched medicines with timing, food and duration", () => {
    const d = decode(SAMPLE);
    expect(d.medicines.map((m) => [m.status, m.drug?.id, m.strength, m.pattern, m.food, m.days])).toEqual([
      ["matched", "metformin", "500 mg", { morning: 1, noon: 0, night: 1 }, "after", 30],
      ["matched", "amlodipine", "5 mg", { morning: 1, noon: 0, night: 0 }, "any", 30],
      ["matched", "atorvastatin", "10 mg", { morning: 0, noon: 0, night: 1 }, "any", 30],
    ]);
    expect(d.medicines.every((m) => m.confidence >= 0.85)).toBe(true);
  });

  it("reads OD / BD / TDS / HS, AC / PC and durations in weeks", () => {
    const d = decode("1) Tab Pantoprazole 40mg OD AC x 14 days\n2. Cap Omeprazole 20 BD before food x 1 wk\n- Tab Cetirizine 10 HS x5d");
    expect(d.medicines.map((m) => [m.drug?.id, m.pattern, m.food, m.days])).toEqual([
      ["pantoprazole", { morning: 1, noon: 0, night: 0 }, "before", 14],
      ["omeprazole", { morning: 1, noon: 0, night: 1 }, "before", 7],
      ["cetirizine", { morning: 0, noon: 0, night: 1 }, "any", 5],
    ]);
  });

  it("matches brand names to the generic, and tolerates a one-letter OCR slip", () => {
    const d = decode("Tab Glycomet 500 1-0-1 x30d\nTab Metfornin 500 1-0-1 x30d");
    expect(d.medicines.map((m) => [m.status, m.drug?.id])).toEqual([
      ["matched", "metformin"],
      ["matched", "metformin"],
    ]);
  });

  it("never guesses: an unreadable line shows the raw text and 'Ask your pharmacist'", () => {
    const d = decode("Tab Gl[?]ide 1-0-0 x30d");
    expect(d.medicines).toHaveLength(1);
    const m = d.medicines[0];
    expect(m.status).toBe("needs_review");
    expect(m.drug).toBeNull();
    expect(m.raw).toBe("Tab Gl[?]ide 1-0-0 x30d");
    expect(m.reasons.join(" ")).toMatch(/could not be read/);
  });

  it("flags a medicine that is not in the drug list instead of guessing a near one", () => {
    const d = decode("Syp Sucralfate 10ml 1-1-1 PC x 1 wk");
    expect(d.medicines[0]).toMatchObject({ status: "needs_review", drug: null, dose: "10 ml", days: 7, food: "after" });
  });

  it("flags lines that could be two medicines, a wrong strength, or no timing", () => {
    expect(decode("Salbutamol SOS").medicines[0].reasons.join(" ")).toMatch(/more than one medicine/);
    expect(decode("Salbutamol 2 puffs SOS").medicines[0]).toMatchObject({ status: "matched", dose: "2 puffs", form: "inhaler" });
    expect(decode("Tab Metformin 5000 1-0-1 x30d").medicines[0].reasons.join(" ")).toMatch(/strength 5000 not recognised/);
    expect(decode("Tab Metformin 500 x30d").medicines[0].reasons.join(" ")).toMatch(/not written/);
    expect(decode("Tab Paracetamol 500 QID x3d").medicines[0].reasons.join(" ")).toMatch(/cannot be set/);
  });

  it("uses the form to tell a syrup from a tablet", () => {
    expect(decode("Syp Paracetamol 120 SOS").medicines[0].drug?.id).toBe("paracetamol_syrup");
    expect(decode("Tab Paracetamol 650 SOS").medicines[0].drug?.id).toBe("paracetamol");
  });

  it("keeps advice and header lines as other text, not medicines", () => {
    const d = decode("Dr. K. Ramesh MBBS\nAvoid spicy food, tea on empty stomach.\nReview after 2 weeks\nTab Amlodipine 5 1-0-0 x30d");
    expect(d.medicines).toHaveLength(1);
    expect(d.otherLines).toEqual(["Dr. K. Ramesh MBBS", "Avoid spicy food, tea on empty stomach.", "Review after 2 weeks"]);
  });

  it("decodes a real transcription of a paper slip (Gemini output, verbatim)", () => {
    const lines = [
      "Dr. K. Ramesh MBBS",
      "Reg. 55120 - Sri Sai Clinic, Erode",
      "Date: 28/11/2026 Name: Ravi C, 46/M",
      "Dx: Acid peptic disease",
      "Rx",
      "1) Tab Pantoprazole 40mg 1-0-0 AC x 14 days",
      "2) Tab Domperidone 10mg 1-0-1 AC x 7 days",
      "3) Syp Sucralfate 10ml 1-1-1 PC x 1 wk",
      "Avoid spicy food, tea on empty stomach.",
      "Review after 2 weeks",
    ];
    const d = decode(lines.join("\n"));
    expect(d.medicines.map((m) => [m.status, m.drug?.id ?? null, m.food, m.days])).toEqual([
      ["matched", "pantoprazole", "before", 14],
      ["matched", "domperidone", "before", 7],
      ["needs_review", null, "after", 7],
    ]);
    expect(d.diagnosis?.conditions).toEqual([]);
    expect(d.otherLines).toHaveLength(6);
  });

  it("similarity is 1 for equal names and drops with edits", () => {
    expect(similarity("Metformin", "metformin")).toBe(1);
    expect(similarity("Metfornin", "Metformin")).toBeGreaterThanOrEqual(0.85);
    expect(similarity("Atenolol", "Amlodipine")).toBeLessThan(0.6);
  });
});

describe("conditions (PRD §3.5: three sources only)", () => {
  it("'Dx: T2DM, HTN' is the doctor's written diagnosis", () => {
    const d = decode(`Dx: T2DM, HTN\n${SAMPLE}`);
    expect(d.diagnosis?.conditions).toEqual(["diabetes", "hypertension"]);
    expect(d.conditions.filter((c) => c.source === "written").map((c) => c.code)).toEqual(["diabetes", "hypertension"]);
    // cholesterol is only suggested by Atorvastatin; the written ones are not repeated as suggestions
    expect(d.conditions.filter((c) => c.source === "from_medicine").map((c) => [c.code, c.evidence])).toEqual([["cholesterol", "Atorvastatin"]]);
  });

  it("without a Dx line, conditions are only suggestions from the medicines, with the reason", () => {
    const d = decode(SAMPLE);
    expect(d.diagnosis).toBeNull();
    expect(d.conditions.map((c) => [c.code, c.source, c.evidence])).toEqual([
      ["diabetes", "from_medicine", "Metformin"],
      ["hypertension", "from_medicine", "Amlodipine"],
      ["cholesterol", "from_medicine", "Atorvastatin"],
    ]);
  });

  it("reads pregnancy notes like G2P1 24 wks without turning them into a condition", () => {
    const d = decode("Dx: G2P1 24 wks, Anaemia");
    expect(d.diagnosis?.pregnancy).toEqual({ gravida: 2, para: 1, weeks: 24 });
    expect(d.diagnosis?.conditions).toEqual(["anaemia"]);
  });

  it("never infers a condition from free text or symptoms", () => {
    const d = decode("Complaints: chest pain, cough, tiredness\nAdvice: walk daily");
    expect(d.conditions).toEqual([]);
    expect(d.medicines).toEqual([]);
  });

  it("unreadable lines suggest nothing", () => {
    expect(decode("Tab Metf[?]rmin 500 1-0-1 x30d").conditions).toEqual([]);
  });

  it("marks TB medicines and the TB condition as sensitive", () => {
    const d = decode("Tab 4FDC 1-0-0 empty stomach x56d");
    expect(d.medicines[0].drug?.id).toBe("tb_4fdc");
    expect(isSensitive(d.medicines[0], dict)).toBe(true);
    expect(d.conditions).toEqual([{ code: "tb", source: "from_medicine", evidence: expect.stringContaining("4FDC"), sensitive: true }]);
  });
});
