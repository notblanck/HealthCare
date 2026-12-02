import { describe, it, expect, beforeAll } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { decodeDigipin, encodeDigipin, normaliseDigipin } from "@/lib/digipin";
import { seededDb } from "./helpers/db";

describe("DIGIPIN (TypeScript)", () => {
  it("matches the examples published by India Post", () => {
    // README of INDIAPOST-gov/digipin
    expect(encodeDigipin(13.11179621, 80.20264269)).toBe("4T396F42L7");
    const c = decodeDigipin("4P3JK852C9");
    expect(c.lat).toBeCloseTo(12.971601, 6);
    expect(c.lng).toBeCloseTo(77.594584, 6);
  });

  it("round-trips within one ~4 m cell", () => {
    for (let i = 0; i < 300; i++) {
      const lat = 8 + Math.random() * 28;
      const lng = 68 + Math.random() * 28;
      const pin = encodeDigipin(lat, lng);
      expect(encodeDigipin(decodeDigipin(pin).lat, decodeDigipin(pin).lng)).toBe(pin);
    }
  });

  it("normalises typed codes and rejects bad ones", () => {
    expect(normaliseDigipin("4t3-96f-42l7")).toBe("4T396F42L7");
    expect(normaliseDigipin("4T396F42L1")).toBeNull();
    expect(() => encodeDigipin(51.5, -0.12)).toThrow();
  });
});

describe("DIGIPIN (Postgres) agrees with the TypeScript port", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await seededDb();
  });
  it("for random points across India", async () => {
    for (let i = 0; i < 100; i++) {
      const lat = 8 + Math.random() * 28;
      const lng = 68 + Math.random() * 28;
      const r = await db.query<{ d: string }>(`select scripd_private.digipin($1, $2) d`, [lat, lng]);
      expect(r.rows[0].d).toBe(encodeDigipin(lat, lng));
    }
  });
});
