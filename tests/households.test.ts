import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { as, one, seededDb } from "./helpers/db";
import { buildSeedSql } from "../scripts/gen-seed.mts";

let db: PGlite;
beforeAll(async () => {
  db = await seededDb();
});

const names = async (email: string, sql: string) => (await as(db, email, () => db.query<{ name: string }>(sql))).rows.map((r) => r.name).sort();

describe("Thiruvallur demo families", () => {
  it("the generated seed matches data/thiruvallur/demo-users.json", () => {
    const json = JSON.parse(readFileSync(join(__dirname, "..", "data", "thiruvallur", "demo-users.json"), "utf8"));
    expect(readFileSync(join(__dirname, "..", "supabase", "seed-thiruvallur.sql"), "utf8")).toBe(buildSeedSql(json));
  });

  it("seeds two households, five members and one VHN, with relative dates", async () => {
    const r = await one<{ seed_thiruvallur: Record<string, number> }>(db, `select scripd_private.seed_thiruvallur()`);
    expect(r.seed_thiruvallur).toEqual({ households: 2, members: 5, workers: 1 });
    const k = await one<{ weeks: number; edd_days: number }>(db, `select (scripd_private.today() - lmp_date) / 7 as weeks, edd - scripd_private.today() as edd_days from patients where name = 'Kavitha'`);
    expect(k).toEqual({ weeks: 24, edd_days: 112 });
    const n = await one<{ months: number }>(db, `select (extract(year from age(scripd_private.today(), dob)) * 12 + extract(month from age(scripd_private.today(), dob)))::int as months from patients where name = 'Nila'`);
    expect(n.months).toBe(16);
  });

  it("each QR token is opaque and unique", async () => {
    const rows = (await db.query<{ qr_token: string; name: string }>(`select qr_token, name from patients where household_id is not null`)).rows;
    expect(new Set(rows.map((r) => r.qr_token)).size).toBe(rows.length);
    for (const r of rows) {
      expect(r.qr_token).toMatch(/^[0-9a-f]{32}$/);
      expect(r.qr_token.toLowerCase()).not.toContain(r.name.toLowerCase().slice(0, 4));
    }
  });
});

describe("who can see which family", () => {
  it("a family sees its own members only", async () => {
    expect(await names("murugan@scripd.example", `select name from patients`)).toEqual(["Murugan", "Test-TB (demo)", "Valli"]);
    expect(await names("kavitha@scripd.example", `select name from patients`)).toEqual(["Kavitha", "Nila"]);
  });

  it("a worker sees every member in her area and no one else", async () => {
    expect(await names("selvi@scripd.example", `select name from patients`)).toEqual(["Kavitha", "Murugan", "Nila", "Test-TB (demo)", "Valli"]);
    expect(await names("selvi@scripd.example", `select name from workers`)).toEqual(["Selvi"]);
  });

  it("a family sees its assigned health worker", async () => {
    expect(await names("kavitha@scripd.example", `select name from workers`)).toEqual(["Selvi"]);
  });

  it("the old Tiruppur demo users see none of it", async () => {
    expect(await names("lakshmi@scripd.example", `select name from patients`)).toEqual(["Lakshmi Sundaram"]);
    expect(await names("lakshmi@scripd.example", `select village as name from households`)).toEqual([]);
  });

  it("the audit log is not readable through the API", async () => {
    await expect(as(db, "selvi@scripd.example", () => db.query(`select count(*) from audit_log`))).rejects.toThrow(/permission denied/);
  });
});

describe("consent (DPDP Act 2023)", () => {
  it("first-use consent is recorded with a timestamp for every member, and audited", async () => {
    const before = await one<{ n: number }>(db, `select count(*)::int n from patients where consent_at is not null and household_id is not null`);
    expect(before.n).toBe(0);
    await as(db, "kavitha@scripd.example", () => db.query(`select record_consent('first_use', 'v1-2026-12', true)`));
    const rows = (await db.query<{ name: string; consent_at: string | null }>(`select name, consent_at from patients where household_id = (select household_id from patients where name = 'Kavitha')`)).rows;
    expect(rows.every((r) => r.consent_at)).toBe(true);
    const audit = await one<{ action: string }>(db, `select action from audit_log order by id desc limit 1`);
    expect(audit.action).toBe("consent.given");
  });

  it("consents and the audit log are append-only", async () => {
    await expect(db.query(`delete from consents`)).rejects.toThrow(/append-only/);
    await expect(db.query(`update audit_log set action = 'x'`)).rejects.toThrow(/append-only/);
  });

  it("only family accounts can record consent, and only for their own members", async () => {
    await expect(as(db, "selvi@scripd.example", () => db.query(`select record_consent('first_use', 'v1', true)`))).rejects.toThrow(/family accounts only/);
    const nila = await one<{ id: string }>(db, `select id from patients where name = 'Nila'`);
    await expect(as(db, "murugan@scripd.example", () => db.query(`select record_consent('add_member', 'v1', true, $1)`, [nila.id]))).rejects.toThrow(/not a member/);
  });
});
