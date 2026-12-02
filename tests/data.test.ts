import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateAll } from "@/data/validate";
import { FILES, type DataFileName } from "@/data/schemas";

const DATA = join(__dirname, "..", "data");
const read = (f: DataFileName) => JSON.parse(readFileSync(join(DATA, f), "utf8"));

/** Reads the real data files, letting a test change one of them in memory. */
function withChange(file: DataFileName, change: (o: Record<string, unknown>) => void) {
  return (f: DataFileName) => {
    const o = read(f);
    if (f === file) change(o);
    return o;
  };
}

describe("data/ guardrails", () => {
  it("every file matches its schema, every record has a source, and references resolve", () => {
    const r = validateAll(read);
    expect(r.errors).toEqual([]);
    expect(r.records).toBeGreaterThan(150);
    expect(Object.keys(FILES)).toHaveLength(11);
  });

  it("reports needs_verification records (a production build must refuse them)", () => {
    const r = validateAll(read);
    expect(r.unverified.length).toBe(r.records);
    expect(r.unverified.some((u) => u.file === "thiruvallur/drugs.json" && u.id === "metformin")).toBe(true);
  });

  it("fails a record without a source", () => {
    const r = validateAll(withChange("thiruvallur/drugs.json", (o) => delete (o.drugs as Record<string, unknown>[])[0].source));
    expect(r.errors.join("\n")).toMatch(/drugs\.json: drugs\.0\.source/);
  });

  it("refuses a verified record without a link and a date", () => {
    const r = validateAll(withChange("thiruvallur/schemes.json", (o) => ((o.schemes as Record<string, unknown>[])[0].status = "verified")));
    expect(r.errors.join("\n")).toMatch(/verified records need source_url and last_verified/);
  });

  it("checks that Muthulakshmi Reddy stages add up to one ₹18,000 benefit", () => {
    const schemes = read("thiruvallur/schemes.json").schemes as { id: string; benefit: { stages: { inr: number }[]; total_inr: number } }[];
    const m = schemes.find((s) => s.id === "mrmbs")!;
    expect(m.benefit.total_inr).toBe(18000);
    expect(schemes.some((s) => s.id === "pmmvy")).toBe(false);
    const r = validateAll(withChange("thiruvallur/schemes.json", (o) => ((o.schemes as typeof schemes).find((s) => s.id === "mrmbs")!.benefit.stages[0].inr = 3000)));
    expect(r.errors.join("\n")).toMatch(/stages add up to 19000/);
  });

  it("catches broken cross-references", () => {
    const r = validateAll(withChange("condition-map.json", (o) => (o.entries as { drug: string }[]).push({ ...(o.entries as { drug: string }[])[0], drug: "no_such_drug" })));
    expect(r.errors.join("\n")).toMatch(/unknown drug no_such_drug/);
  });

  it("stores ID numbers as the last 4 digits only, and no Aadhaar field exists", () => {
    const txt = readFileSync(join(DATA, "thiruvallur/demo-users.json"), "utf8");
    expect(txt).not.toMatch(/aadhaar/i);
    const r = validateAll(withChange("thiruvallur/demo-users.json", (o) => ((o.households as { members: { abha_last4?: string }[] }[])[0].members[0].abha_last4 = "12345678901234")));
    expect(r.errors.join("\n")).toMatch(/last 4 digits/);
  });

  it("marks TB, HIV and mental-health medicines as sensitive", () => {
    const drugs = read("thiruvallur/drugs.json").drugs as { id: string; sensitive: string | null }[];
    expect(drugs.filter((d) => d.sensitive).map((d) => d.sensitive).sort()).toEqual(["hiv", "mental_health", "mental_health", "tb", "tb", "tb"]);
  });
});
