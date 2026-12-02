import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { as, one, seededDb } from "./helpers/db";
import { encodeDigipin } from "@/lib/digipin";

let db: PGlite;
beforeAll(async () => {
  db = await seededDb();
});

type Rx = { viewer?: string; denied?: boolean; rx: { code: string; received_at: string | null }; items: { id: string; name: string; total: number; dispensed: number }[]; patient: { home_digipin: string | null } };

describe("seed", () => {
  it("creates the demo", async () => {
    const r = await one<{ seed_demo: Record<string, number> }>(db, `select scripd_private.seed_demo()`);
    expect(r.seed_demo.logins).toBe(10);
    expect(r.seed_demo.prescriptions).toBe(6);
    expect(r.seed_demo.dose_logs).toBeGreaterThan(50);
  });

  it("stores DIGIPINs that match the TypeScript encoder", async () => {
    const rows = (await db.query<{ lat: number; lng: number; digipin: string }>(`select lat, lng, digipin from public.clinics union all select lat, lng, digipin from public.pharmacies`)).rows;
    for (const r of rows) expect(r.digipin).toBe(encodeDigipin(r.lat, r.lng));
  });
});

describe("row level security", () => {
  it("patients see only their own prescriptions", async () => {
    const codes = await as(db, "lakshmi@scripd.example", async () => (await db.query<{ code: string }>(`select code from prescriptions`)).rows.map((r) => r.code));
    expect(codes).toContain("LKSM3DBT");
    expect(codes).not.toContain("ARUN4FVR");
    const other = await as(db, "lakshmi@scripd.example", () => one<{ get_rx: Rx }>(db, `select get_rx('ARUN4FVR')`));
    expect(other.get_rx.denied).toBe(true);
  });

  it("anonymous callers see nothing", async () => {
    const n = await as(db, null, () => one<{ n: number }>(db, `select count(*)::int n from prescriptions`));
    expect(n.n).toBe(0);
  });

  it("doctors see their clinic's prescriptions, not another clinic's", async () => {
    const codes = await as(db, "karthik@scripd.example", async () => (await db.query<{ code: string }>(`select code from prescriptions`)).rows.map((r) => r.code));
    expect(codes).toEqual(["KAVN7AMX"]);
  });

  it("a pharmacy can open any prescription by its code but sees the home DIGIPIN only with an order", async () => {
    const r = await as(db, "amman@scripd.example", () => one<{ get_rx: Rx }>(db, `select get_rx('lksm-3dbt')`));
    expect(r.get_rx.viewer).toBe("pharmacy");
    expect(r.get_rx.patient.home_digipin).toBeNull();
    const k = await as(db, "kumaran@scripd.example", () => one<{ get_rx: Rx }>(db, `select get_rx('LKSM3DBT')`));
    expect(k.get_rx.patient.home_digipin).toMatch(/^[2-9CFJKLMPT]{10}$/);
  });
});

describe("prescription flow", () => {
  it("doctor issues, patient receives once, pharmacy dispenses within limits", async () => {
    const patient = await one<{ id: string }>(db, `select id from patients where name = 'Ravi Chandran'`);
    const code = await as(db, "meenakshi@scripd.example", async () => {
      const found = await db.query(`select * from find_patients('ravi')`);
      expect(found.rows).toHaveLength(1);
      const r = await one<{ issue_prescription: string }>(db, `select issue_prescription($1::jsonb)`, [
        JSON.stringify({
          patient_id: patient.id,
          diagnosis: "Viral fever",
          tests: ["CBC", " "],
          follow_up_on: null,
          items: [
            { name: "Paracetamol", strength: "650 mg", morning: 1, afternoon: 1, night: 1, food: "after", days: 3 },
            { name: "ORS", dose: "1 sachet", morning: 0, afternoon: 0, night: 0, sos: true, food: "any", days: null },
          ],
        }),
      ]);
      return r.issue_prescription;
    });
    expect(code).toMatch(/^[2-9A-HJ-NP-Z]{8}$/);

    const first = await as(db, "ravi@scripd.example", () => one<{ receive_prescription: boolean }>(db, `select receive_prescription($1)`, [code]));
    const again = await as(db, "ravi@scripd.example", () => one<{ receive_prescription: boolean }>(db, `select receive_prescription($1)`, [code]));
    expect([first.receive_prescription, again.receive_prescription]).toEqual([true, false]);

    const rx = await as(db, "sakthi@scripd.example", () => one<{ get_rx: Rx }>(db, `select get_rx($1)`, [code]));
    const para = rx.get_rx.items[0];
    expect(Number(para.total)).toBe(9);
    // purpose filled in from the formulary by name
    const purpose = await one<{ purpose: string }>(db, `select purpose from prescription_items where id = $1`, [para.id]);
    expect(purpose.purpose).toMatch(/fever/);

    await as(db, "sakthi@scripd.example", () => db.query(`select dispense($1, $2::jsonb)`, [code, JSON.stringify([{ item_id: para.id, qty: 6 }])]));
    await expect(
      as(db, "sakthi@scripd.example", () => db.query(`select dispense($1, $2::jsonb)`, [code, JSON.stringify([{ item_id: para.id, qty: 4 }])])),
    ).rejects.toThrow(/only 3 left/);
  });

  it("rejects bad prescriptions and non-doctors", async () => {
    const patient = await one<{ id: string }>(db, `select id from patients limit 1`);
    const bad = (items: unknown[]) =>
      as(db, "meenakshi@scripd.example", () => db.query(`select issue_prescription($1::jsonb)`, [JSON.stringify({ patient_id: patient.id, items })]));
    await expect(bad([])).rejects.toThrow(/at least one/);
    await expect(bad([{ name: "X", morning: 0, afternoon: 0, night: 0 }])).rejects.toThrow(/time of day/);
    await expect(bad([{ name: "X", morning: 9 }])).rejects.toThrow(/between 0 and 4/);
    await expect(
      as(db, "lakshmi@scripd.example", () => db.query(`select issue_prescription($1::jsonb)`, [JSON.stringify({ patient_id: patient.id, items: [{ name: "X", morning: 1 }] })])),
    ).rejects.toThrow(/doctors only/);
  });

  it("issued prescriptions cannot be edited or deleted", async () => {
    await expect(db.query(`update prescriptions set diagnosis = 'changed' where code = 'LKSM3DBT'`)).rejects.toThrow(/append-only/);
    await expect(db.query(`delete from prescription_items where rx_id = (select id from prescriptions where code = 'LKSM3DBT')`)).rejects.toThrow(/append-only/);
  });

  it("logs doses only for the patient's own medicine and its scheduled times", async () => {
    const item = await one<{ id: string }>(db, `select i.id from prescription_items i join prescriptions r on r.id = i.rx_id where r.code = 'LKSM3DBT' and i.name = 'Atorvastatin'`);
    await as(db, "lakshmi@scripd.example", () => db.query(`select log_dose($1, scripd_private.today(), 'night', 'taken')`, [item.id]));
    await expect(as(db, "lakshmi@scripd.example", () => db.query(`select log_dose($1, scripd_private.today(), 'morning', 'taken')`, [item.id]))).rejects.toThrow(/not taken at that time/);
    await expect(as(db, "arun@scripd.example", () => db.query(`select log_dose($1, scripd_private.today(), 'night', 'taken')`, [item.id]))).rejects.toThrow(/not your medicine/);
    await as(db, "lakshmi@scripd.example", () => db.query(`select log_dose($1, scripd_private.today(), 'night', null)`, [item.id]));
  });

  it("orders need a home DIGIPIN in range and allow one open order", async () => {
    const ph = await one<{ id: string }>(db, `select id from pharmacies where name = 'Sri Kumaran Medicals'`);
    await expect(as(db, "ravi@scripd.example", () => db.query(`select place_order('RVCH6BKP', $1, 'delivery')`, [ph.id]))).rejects.toThrow(/home DIGIPIN/);
    const pin = await as(db, "ravi@scripd.example", () => one<{ set_home: string }>(db, `select set_home(11.1075, 77.3450, '5 Test Street')`));
    expect(pin.set_home).toBe(encodeDigipin(11.1075, 77.345));
    // Ravi's pickup order is still open
    await expect(as(db, "ravi@scripd.example", () => db.query(`select place_order('RVCH6BKP', $1, 'delivery')`, [ph.id]))).rejects.toThrow(/open order/);
    const code = await as(db, "arun@scripd.example", () => one<{ place_order: string }>(db, `select place_order('ARUN4FVR', $1, 'delivery')`, [ph.id]));
    expect(code.place_order).toMatch(/^OR/);
    const seen = await as(db, "kumaran@scripd.example", () => one<{ deliver_digipin: string }>(db, `select deliver_digipin from pharmacy_orders where code = $1`, [code.place_order]));
    expect(seen.deliver_digipin).toMatch(/^[2-9CFJKLMPT]{10}$/);
  });

  it("patients can save an AI-read paper prescription as unverified", async () => {
    const code = await as(db, "fatima@scripd.example", () =>
      one<{ save_scanned_prescription: string }>(db, `select save_scanned_prescription($1::jsonb)`, [
        JSON.stringify({ doctor_name: "Dr. K. Rao", items: [{ name: "Montelukast", strength: "10 mg", night: 1, days: 10 }] }),
      ]),
    );
    const r = await as(db, "fatima@scripd.example", () => one<{ source: string; verified: boolean }>(db, `select source, verified from prescriptions where code = $1`, [code.save_scanned_prescription]));
    expect(r).toEqual({ source: "scanned", verified: false });
  });
});
