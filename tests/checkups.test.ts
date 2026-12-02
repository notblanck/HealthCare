import { describe, expect, it } from "vitest";
import { addOffset, memberCheckups, sortTimeline, type Completion, type MemberFacts } from "@/lib/checkups/schedule";
import { schedules } from "@/data";

const rules = schedules.rules;
const name = (id: string) => rules.find((r) => r.id === id)?.name ?? id;
const vac = (id: string) => schedules.vaccines.find((v) => v.id === id)?.name ?? id;
const TODAY = "2026-12-02";
const run = (m: MemberFacts, done: Completion[] = []) => memberCheckups(rules, m, done, TODAY, name, vac);
const byRule = (ev: ReturnType<typeof run>, id: string) => ev.filter((e) => e.ruleId === id);

// Nila: 16 months old (born 16 months and 5 days ago)
const NILA_DOB = addOffset(addOffset(TODAY, { months: -16 }), { days: -5 });
const nila: MemberFacts = { id: "nila", persona: "child", dob: NILA_DOB, lmp_date: null, edd: null, confirmedConditions: [] };

describe("dates", () => {
  it("adds calendar months, clamping to the end of a short month", () => {
    expect(addOffset("2026-01-31", { months: 1 })).toBe("2026-02-28");
    expect(addOffset("2025-08-26", { weeks: 6 })).toBe("2025-10-07");
  });
});

describe("child vaccines (UIP, from the date of birth)", () => {
  it("Nila's next vaccines are the 16–24 month dose, dated from her birthday", () => {
    const done: Completion[] = ["uip_birth", "uip_6w", "uip_10w", "uip_14w", "uip_9m"].map((r) => ({ rule_id: r, occurrence: 1, done_on: addOffset(NILA_DOB, { days: 10 }) }));
    const ev = run(nila, done);
    const next = byRule(ev, "uip_16m")[0];
    expect(next.date).toBe(addOffset(NILA_DOB, { months: 16 }));
    expect(next.windowEnd).toBe(addOffset(NILA_DOB, { months: 24 }));
    expect(next.status).toBe("due");
    expect(next.items).toEqual(["MR-2 (measles-rubella)", "DPT booster-1", "OPV booster"]);
    expect(byRule(ev, "uip_9m")[0].status).toBe("done");
    expect(byRule(ev, "uip_5y")[0]).toMatchObject({ status: "upcoming", date: addOffset(NILA_DOB, { years: 5 }) });
  });

  it("a missed vaccine is overdue, with its due-by date", () => {
    const ev = run(nila);
    const six = byRule(ev, "uip_6w")[0];
    expect(six).toMatchObject({ status: "overdue", windowEnd: addOffset(NILA_DOB, { weeks: 10 }) });
    expect(sortTimeline(ev)[0].status).toBe("overdue");
  });

  it("Vitamin A every 6 months from 9 months, deworming every 6 months from 1 year, growth every month", () => {
    const ev = run(nila, [{ rule_id: "vitamin_a", occurrence: 1, done_on: addOffset(NILA_DOB, { months: 15 }) }]);
    expect(byRule(ev, "vitamin_a").map((e) => [e.status, e.date])).toEqual([
      ["done", addOffset(NILA_DOB, { months: 15 })],
      ["upcoming", addOffset(NILA_DOB, { months: 21 })],
    ]);
    expect(byRule(ev, "deworming").map((e) => e.date)).toEqual([addOffset(NILA_DOB, { months: 12 }), addOffset(NILA_DOB, { months: 18 })]);
    expect(byRule(ev, "growth_monthly")[0].date).toBe(addOffset(NILA_DOB, { months: 16 }));
  });

  it("JE is not scheduled until the DHO confirms it", () => {
    expect(run(nila).flatMap((e) => e.items).join(" ")).not.toMatch(/JE/);
  });
});

describe("pregnancy (from the LMP)", () => {
  const LMP = addOffset(TODAY, { weeks: -24 });
  const kavitha: MemberFacts = { id: "k", persona: "pregnant", dob: "2000-08-24", lmp_date: LMP, edd: addOffset(LMP, { days: 280 }), confirmedConditions: [] };
  const done: Completion[] = [
    { rule_id: "preg_register", occurrence: 1, done_on: addOffset(LMP, { weeks: 9 }) },
    { rule_id: "anc1", occurrence: 1, done_on: addOffset(LMP, { weeks: 9 }) },
    { rule_id: "td1", occurrence: 1, done_on: addOffset(LMP, { weeks: 9 }) },
    { rule_id: "anc2", occurrence: 1, done_on: addOffset(LMP, { weeks: 20 }) },
  ];

  it("at 24 weeks: ANC 1–2 done, sugar test due now, ANC 3 from week 28, the next PMSMA day", () => {
    const ev = run(kavitha, done);
    expect(byRule(ev, "anc2")[0].status).toBe("done");
    expect(byRule(ev, "ogtt_24_28")[0].status).toBe("due");
    expect(byRule(ev, "anc3")[0]).toMatchObject({ status: "upcoming", date: addOffset(LMP, { weeks: 28 }) });
    expect(byRule(ev, "pmsma_day")[0].date).toBe("2026-12-09");
    expect(byRule(ev, "ifa_180")[0].status).toBe("ongoing");
  });

  it("Td-2 is dated 4 weeks after Td-1, and waits if Td-1 is not recorded", () => {
    expect(byRule(run(kavitha, done), "td2")[0]).toMatchObject({ date: addOffset(addOffset(LMP, { weeks: 9 }), { weeks: 4 }) });
    expect(byRule(run(kavitha, []), "td2")[0]).toMatchObject({ status: "waiting", reason: "After Td injection 1" });
  });
});

describe("elders: only confirmed conditions drive schedules (guardrail 20)", () => {
  const murugan: MemberFacts = { id: "m", persona: "elder", dob: "1959-08-24", lmp_date: null, edd: null, confirmedConditions: [] };
  it("no NCD checks from suggestions alone", () => {
    expect(run(murugan)).toEqual([]);
  });
  it("confirmed diabetes: monthly BP + sugar, HbA1c every 3 months, yearly eye and foot checks", () => {
    const ev = run({ ...murugan, confirmedConditions: ["diabetes"] }, [{ rule_id: "ncd_monthly", occurrence: 1, done_on: "2026-11-20" }]);
    expect(byRule(ev, "ncd_monthly")[0]).toMatchObject({ status: "upcoming", date: "2026-12-20" });
    expect(byRule(ev, "hba1c_quarterly")[0]).toMatchObject({ status: "due", reason: "Not recorded yet" });
    expect(ev.map((e) => e.ruleId).sort()).toEqual(["eye_yearly", "foot_yearly", "hba1c_quarterly", "ncd_monthly"]);
  });
});
