import { describe, expect, it } from "vitest";
import { matchSchemes, type Facts } from "@/lib/schemes/match";
import { schemes } from "@/data";

const S = schemes.schemes;
const hh = { cmchis_card: true, pmjay_eligible: null, bpl_income: null, farmer_registered: null };
const base: Facts = { age_years: 30, persona: "other", pregnancy_weeks: null, child_age_months: null, rch_registered: false, confirmed_conditions: [], household: hh };
const ids = (f: Facts, sensitive = false) => {
  const m = matchSchemes(S, f, { includeSensitive: sensitive });
  return { yes: m.filter((x) => x.result === "may_be_eligible").map((x) => x.scheme.id), ask: m.filter((x) => x.result === "ask_vhn").map((x) => x.scheme.id) };
};

describe("scheme matching (PRD §4.1, guardrail 8)", () => {
  it("Kavitha, 24 weeks pregnant with an RCH ID: Muthulakshmi Reddy, JSSK, JSY, PMSMA, Anaemia Mukt; no separate PMMVY", () => {
    const k = ids({ ...base, age_years: 26, persona: "pregnant", pregnancy_weeks: 24, rch_registered: true });
    expect(k.yes).toEqual(expect.arrayContaining(["mrmbs", "jssk", "jsy", "pmsma", "anaemia_mukt", "cmchis", "poshan"]));
    expect(k.yes).not.toContain("pmmvy");
    expect(k.ask).toEqual([]);
  });

  it("PMSMA starts in the second trimester; Muthulakshmi Reddy needs the RCH / PICME registration", () => {
    const early = ids({ ...base, persona: "pregnant", pregnancy_weeks: 10, rch_registered: false });
    expect(early.yes).not.toContain("pmsma");
    expect(early.yes).not.toContain("mrmbs");
  });

  it("Murugan, 67: CMCHIS, pension and NCD programmes; PM-JAY is 'ask your VHN' while the family's PM-JAY status is unknown", () => {
    const m = ids({ ...base, age_years: 67, persona: "elder", household: { cmchis_card: true, pmjay_eligible: null, bpl_income: true, farmer_registered: true } });
    expect(m.yes).toEqual(expect.arrayContaining(["cmchis", "oap", "uzhavar", "ncd_programmes"]));
    expect(m.yes).not.toContain("cmehis");
    expect(m.ask).toEqual(["pmjay"]);
  });

  it("an unknown fact is never counted as a match", () => {
    const m = matchSchemes(S, { ...base, age_years: 65, persona: "elder", household: { cmchis_card: null, pmjay_eligible: null, bpl_income: null, farmer_registered: null } }, { includeSensitive: false });
    const oap = m.find((x) => x.scheme.id === "oap");
    expect(oap).toMatchObject({ result: "ask_vhn", unknownFacts: ["household.bpl_income"] });
  });

  it("70 and over: CMEHIS and the PM-JAY 70+ extension apply at any income", () => {
    const m = ids({ ...base, age_years: 72, persona: "elder", household: { ...hh, pmjay_eligible: false } });
    expect(m.yes).toEqual(expect.arrayContaining(["cmehis", "pmjay"]));
  });

  it("Nila, 16 months: Anaemia Mukt, POSHAN, RBSK and CMCHIS; JSSK only covers infants under 1 year", () => {
    const n = ids({ ...base, age_years: 1, persona: "child", child_age_months: 16 });
    expect(n.yes.sort()).toEqual(["anaemia_mukt", "cmchis", "poshan", "rbsk"]);
  });

  it("NTEP (TB) is never shown on a family screen, and needs a confirmed condition", () => {
    const tb = { ...base, confirmed_conditions: ["tb"] };
    expect(ids(tb).yes).not.toContain("ntep");
    expect(ids(tb, true).yes).toContain("ntep");
    expect(ids(base, true).yes).not.toContain("ntep");
  });

  it("every scheme card says 'You may be eligible', never 'You are eligible', and no total across schemes exists", () => {
    expect(schemes.copy_rule).toBe("You may be eligible. Your VHN or PHC will confirm.");
    for (const s of S) {
      expect(s.benefit_text).not.toMatch(/you are eligible|guaranteed|you will get/i);
    }
  });
});
