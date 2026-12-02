/**
 * Guardrail check for data/ (PRD guardrails 7 and 10; acceptance "CI fails if…").
 *
 *   node scripts/check-data.mts                         # demo build: shape, sources, cross-references
 *   SCRIPD_BUILD=production node scripts/check-data.mts  # also fails on any needs_verification record
 *   node scripts/check-data.mts --write-schemas          # regenerate data/schema/*.schema.json
 *
 * Runs before every `next build` (npm "prebuild") and in CI.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { FILES, type DataFileName } from "../src/data/schemas.ts";
import { validateAll } from "../src/data/validate.ts";

const DATA = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
const mode = process.env.SCRIPD_BUILD === "production" ? "production" : "demo";

if (process.argv.includes("--write-schemas")) {
  mkdirSync(join(DATA, "schema"), { recursive: true });
  for (const [file, schema] of Object.entries(FILES)) {
    const out = join(DATA, "schema", file.replace(/^thiruvallur\//, "").replace(/\.json$/, ".schema.json"));
    writeFileSync(out, JSON.stringify(z.toJSONSchema(schema, { unrepresentable: "any" }), null, 2) + "\n");
  }
  console.log("wrote data/schema/*.schema.json");
}

const report = validateAll((file: DataFileName) => JSON.parse(readFileSync(join(DATA, file), "utf8")));

if (report.errors.length) {
  console.error(`✗ data check failed (${report.errors.length} problem${report.errors.length === 1 ? "" : "s"}):`);
  for (const e of report.errors) console.error("  - " + e);
  process.exit(1);
}

console.log(`✓ ${report.records} records in data/ have a source, a status and valid references.`);
if (report.unverified.length) {
  const byFile = new Map<string, number>();
  for (const u of report.unverified) byFile.set(u.file, (byFile.get(u.file) ?? 0) + 1);
  const summary = [...byFile].map(([f, n]) => `${f}: ${n}`).join(", ");
  if (mode === "production") {
    console.error(`✗ production build blocked: ${report.unverified.length} records are still needs_verification (${summary}).`);
    process.exit(1);
  }
  console.log(`  demo build: ${report.unverified.length} records are needs_verification and will show "Being checked" (${summary}).`);
}
