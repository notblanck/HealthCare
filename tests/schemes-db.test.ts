import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, one, seededDb } from "./helpers/db";

let db: PGlite;
beforeAll(async () => {
  db = await seededDb();
});

describe("benefit stages and checkup completions", () => {
  it("Kavitha's Muthulakshmi Reddy tracker: stages 1–2 received (₹8,000), 3–5 pending (₹10,000)", async () => {
    const r = await as(db, "kavitha@scripd.example", () =>
      db.query<{ stage: number; status: string; has_date: boolean }>(`select stage, status, coalesce(status_on, expected_on) is not null as has_date from scheme_stages order by stage`),
    );
    expect(r.rows).toEqual([
      { stage: 1, status: "received", has_date: true },
      { stage: 2, status: "received", has_date: true },
      { stage: 3, status: "pending", has_date: true },
      { stage: 4, status: "pending", has_date: true },
      { stage: 5, status: "pending", has_date: true },
    ]);
  });

  it("Nila's past vaccines are recorded relative to her birthday", async () => {
    const r = await as(db, "kavitha@scripd.example", () =>
      db.query<{ rule_id: string; days: number }>(`select c.rule_id, c.done_on - p.dob as days from schedule_completions c join patients p on p.id = c.member_id where p.name = 'Nila' and c.rule_id like 'uip%' order by c.done_on`),
    );
    expect(r.rows.map((x) => x.rule_id)).toEqual(["uip_birth", "uip_6w", "uip_10w", "uip_14w", "uip_9m"]);
    expect(r.rows[1].days).toBe(44);
  });

  it("another family and the old demo users see none of it; the area worker sees it", async () => {
    const m = await as(db, "murugan@scripd.example", () => one<{ n: number }>(db, `select count(*)::int n from scheme_stages`));
    expect(m.n).toBe(0);
    const s = await as(db, "selvi@scripd.example", () => one<{ n: number }>(db, `select count(*)::int n from schedule_completions`));
    expect(s.n).toBeGreaterThan(10);
  });
});

describe("Ask my VHN", () => {
  it("creates a task for the health worker, only for your own family", async () => {
    const kav = await one<{ id: string }>(db, `select id from patients where name = 'Kavitha'`);
    await as(db, "kavitha@scripd.example", () => db.query(`select ask_worker($1, 'scheme', 'Kavitha asked about PMSMA')`, [kav.id]));
    const t = await as(db, "selvi@scripd.example", () => db.query<{ code: string; text: string }>(`select code, text from actions where code = 'ask_scheme'`));
    expect(t.rows).toEqual([{ code: "ask_scheme", text: "Kavitha asked about PMSMA" }]);
    await expect(as(db, "murugan@scripd.example", () => db.query(`select ask_worker($1, 'scheme', 'x')`, [kav.id]))).rejects.toThrow(/not a member/);
  });
});

describe("Delete my family's data (DPDP Act 2023)", () => {
  it("needs the word DELETE, and only a family login can do it", async () => {
    await expect(as(db, "kavitha@scripd.example", () => db.query(`select delete_family_data('yes')`))).rejects.toThrow(/type DELETE/);
    await expect(as(db, "selvi@scripd.example", () => db.query(`select delete_family_data('DELETE')`))).rejects.toThrow(/family accounts only/);
  });

  it("erases every member, prescription, dose, stage, completion, consent and the login; leaves an anonymous audit line", async () => {
    const hh = await one<{ id: string }>(db, `select household_id as id from patients where name = 'Kavitha'`);
    const r = await as(db, "kavitha@scripd.example", () => one<{ delete_family_data: number }>(db, `select delete_family_data('DELETE')`));
    expect(r.delete_family_data).toBe(2);
    const left = await one<Record<string, number>>(
      db,
      `select (select count(*)::int from patients where household_id = $1) members,
              (select count(*)::int from households where id = $1) households,
              (select count(*)::int from prescriptions p where not exists (select 1 from patients x where x.id = p.patient_id)) orphan_rx,
              (select count(*)::int from scheme_stages) stages,
              (select count(*)::int from auth.users where email = 'kavitha@scripd.example') logins,
              (select count(*)::int from demo_accounts where email = 'kavitha@scripd.example') listed`,
      [hh.id],
    );
    expect(left).toEqual({ members: 0, households: 0, orphan_rx: 0, stages: 0, logins: 0, listed: 0 });
    const audit = await one<{ action: string; member_id: string | null; actor: string | null }>(db, `select action, member_id, actor from audit_log order by id desc limit 1`);
    expect(audit).toEqual({ action: "data.erased", member_id: null, actor: null });
    // Murugan's family is untouched
    const other = await one<{ n: number }>(db, `select count(*)::int n from patients where name = 'Murugan'`);
    expect(other.n).toBe(1);
  });
});
