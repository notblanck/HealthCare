import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, one, seededDb } from "./helpers/db";
import { createDecoder, isSensitive } from "@/lib/rx/decode";
import { conditionMap, drugs, dxAbbreviations, shorthand } from "@/data";

const DICT = { drugs, shorthand, dx: dxAbbreviations, conditionMap };
const decode = createDecoder(DICT);
let db: PGlite;
beforeAll(async () => {
  db = await seededDb();
});

const memberId = async (name: string) => (await one<{ id: string }>(db, `select id from patients where name = $1`, [name])).id;

/** The payload the server action builds from a decoded prescription. */
function payload(member: string, text: string) {
  const d = decode(text);
  return {
    member_id: member,
    source: "typed",
    raw_text: text,
    diagnosis_written: d.diagnosis?.raw ?? null,
    decoder_version: "1",
    items: d.medicines.map((m) => ({
      name: m.drug?.generic ?? m.raw,
      strength: m.strength,
      form: m.form,
      dose: m.dose,
      morning: m.pattern?.morning ?? 0,
      afternoon: m.pattern?.noon ?? 0,
      night: m.pattern?.night ?? 0,
      sos: m.sos,
      food: m.food,
      days: m.days,
      purpose: m.drug?.use ?? null,
      raw_line: m.raw,
      drug_key: m.drug?.id ?? null,
      confidence: m.confidence,
      needs_review: m.status !== "matched",
      sensitive: isSensitive(m, DICT),
    })),
    conditions: d.conditions,
  };
}

describe("sensitive conditions stay off the family view (guardrails 20, 22)", () => {
  it("the family sees Kavitha's iron and calcium but never the TB prescription or condition", async () => {
    const meds = await as(db, "murugan@scripd.example", () => db.query<{ name: string }>(`select name from prescription_items`));
    expect(meds.rows).toEqual([]);
    const tb = await as(db, "murugan@scripd.example", () => db.query(`select * from conditions where code = 'tb'`));
    expect(tb.rows).toEqual([]);
    const kav = await as(db, "kavitha@scripd.example", () => db.query<{ name: string }>(`select name from prescription_items order by position`));
    expect(kav.rows.map((r) => r.name)).toEqual(["Iron + Folic acid", "Calcium + Vitamin D3"]);
  });

  it("the assigned health worker sees the TB prescription and condition", async () => {
    const rx = await as(db, "selvi@scripd.example", () => db.query<{ sensitive: boolean }>(`select sensitive from prescriptions where sensitive`));
    expect(rx.rows).toHaveLength(1);
    const c = await as(db, "selvi@scripd.example", () => db.query<{ code: string; source: string }>(`select code, source from conditions where code = 'tb'`));
    expect(c.rows).toEqual([{ code: "tb", source: "written" }]);
  });

  it("the seed recorded Kavitha's dose history, with the missed doses missing", async () => {
    const n = await as(db, "kavitha@scripd.example", () => one<{ n: number }>(db, `select count(*)::int n from dose_logs`));
    expect(n.n).toBe(26 * 2 - 3);
  });
});

describe("saving a decoded prescription", () => {
  it("saves matched lines as reminders, unclear lines unscheduled, and conditions as suggestions", async () => {
    const murugan = await memberId("Murugan");
    const text = "Tab Metformin 500 1-0-1 A/F x30d\nTab Amlodipine 5 1-0-0 x30d\nTab Atorvastatin 10 0-0-1 x30d\nTab Gl[?]ide 1-0-0 x30d";
    const rx = await as(db, "murugan@scripd.example", () => one<{ save_member_prescription: string }>(db, `select save_member_prescription($1::jsonb)`, [JSON.stringify(payload(murugan, text))]));
    const items = await as(db, "murugan@scripd.example", () =>
      db.query<{ name: string; morning: string; needs_review: boolean; end_on: string | null }>(`select name, morning, needs_review, end_on from prescription_items where rx_id = $1 order by position`, [rx.save_member_prescription]),
    );
    expect(items.rows.map((r) => [r.name, Number(r.morning), r.needs_review, r.end_on != null])).toEqual([
      ["Metformin", 1, false, true],
      ["Amlodipine", 1, false, true],
      ["Atorvastatin", 0, false, true],
      ["Tab Gl[?]ide 1-0-0 x30d", 0, true, false],
    ]);
    const conds = await as(db, "murugan@scripd.example", () => db.query<{ code: string; status: string }>(`select code, status from conditions where member_id = $1 order by code`, [murugan]));
    expect(conds.rows).toEqual([
      { code: "cholesterol", status: "suggested" },
      { code: "diabetes", status: "suggested" },
      { code: "hypertension", status: "suggested" },
    ]);
    const raw = await as(db, "murugan@scripd.example", () => one<{ raw_text: string }>(db, `select raw_text from prescriptions where id = $1`, [rx.save_member_prescription]));
    expect(raw.raw_text).toBe(text);
  });

  it("a Dx line is stored as the doctor's (confirmed) diagnosis", async () => {
    const valli = await memberId("Valli");
    await as(db, "murugan@scripd.example", () => db.query(`select save_member_prescription($1::jsonb)`, [JSON.stringify(payload(valli, "Dx: HTN\nTab Amlodipine 5 1-0-0 x30d"))]));
    const c = await as(db, "murugan@scripd.example", () => db.query<{ code: string; source: string; status: string }>(`select code, source, status from conditions where member_id = $1`, [valli]));
    expect(c.rows).toEqual([{ code: "hypertension", source: "written", status: "confirmed" }]);
  });

  it("refuses to schedule a line that was not confidently matched", async () => {
    const murugan = await memberId("Murugan");
    const p = payload(murugan, "Tab Metformin 500 1-0-1 x30d");
    p.items[0].confidence = 0.6;
    await expect(as(db, "murugan@scripd.example", () => db.query(`select save_member_prescription($1::jsonb)`, [JSON.stringify(p)]))).rejects.toThrow(/confidently matched/);
  });

  it("only the member's own family can save for them", async () => {
    const nila = await memberId("Nila");
    await expect(as(db, "murugan@scripd.example", () => db.query(`select save_member_prescription($1::jsonb)`, [JSON.stringify(payload(nila, "Tab Paracetamol 500 SOS"))]))).rejects.toThrow(/not a member/);
    await expect(as(db, "selvi@scripd.example", () => db.query(`select save_member_prescription($1::jsonb)`, [JSON.stringify(payload(nila, "Tab Paracetamol 500 SOS"))]))).rejects.toThrow(/not a member/);
  });

  it("the family logs doses for any member, but not for unclear lines", async () => {
    const item = await one<{ id: string }>(db, `select i.id from prescription_items i join patients p on p.id = (select patient_id from prescriptions where id = i.rx_id) where p.name = 'Murugan' and i.name = 'Metformin' limit 1`);
    await as(db, "murugan@scripd.example", () => db.query(`select log_dose($1, scripd_private.today(), 'morning', 'taken')`, [item.id]));
    const review = await one<{ id: string }>(db, `select id from prescription_items where needs_review limit 1`);
    await expect(as(db, "murugan@scripd.example", () => db.query(`select log_dose($1, scripd_private.today(), 'morning', 'taken')`, [review.id]))).rejects.toThrow(/not your medicine/);
    await expect(as(db, "kavitha@scripd.example", () => db.query(`select log_dose($1, scripd_private.today(), 'morning', 'taken')`, [item.id]))).rejects.toThrow(/not your medicine/);
  });

  it("'Something looks wrong?' creates a task for the health worker", async () => {
    const rx = await one<{ id: string }>(db, `select r.id from prescriptions r join patients p on p.id = r.patient_id where p.name = 'Murugan' limit 1`);
    await as(db, "murugan@scripd.example", () => db.query(`select flag_prescription($1, null)`, [rx.id]));
    const tasks = await as(db, "selvi@scripd.example", () => db.query<{ code: string; owner: string }>(`select code, owner from actions`));
    expect(tasks.rows).toEqual([{ code: "rx_review", owner: "worker" }]);
  });
});
