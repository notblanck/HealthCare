/**
 * Validates every file in data/: shape (schemas.ts), provenance on every
 * record, unique ids and cross-references. Also lists records that are still
 * `needs_verification`, which a production build must not contain
 * (PRD guardrail 10).
 *
 * Pure: the caller passes a function that reads a data file, so the same code
 * runs in Vitest, in scripts/check-data.mts (plain Node) and nowhere else.
 */
import { FILES, type DataFileName } from "./schemas.ts";

export type Unverified = { file: string; path: string; id: string | null };
export type Report = { errors: string[]; unverified: Unverified[]; records: number };

/** Walks a parsed file and returns every object that carries a `status` (= a sourced record). */
function records(node: unknown, path: string, out: { path: string; rec: Record<string, unknown> }[] = []) {
  if (Array.isArray(node)) node.forEach((x, i) => records(x, `${path}[${i}]`, out));
  else if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    if ("status" in o) out.push({ path, rec: o });
    for (const [k, v] of Object.entries(o)) records(v, path ? `${path}.${k}` : k, out);
  }
  return out;
}

function dupes(ids: string[]) {
  return [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
}

export function validateAll(read: (file: DataFileName) => unknown): Report {
  const errors: string[] = [];
  const unverified: Unverified[] = [];
  const parsed: Partial<Record<DataFileName, unknown>> = {};
  let count = 0;

  for (const [file, schema] of Object.entries(FILES) as [DataFileName, (typeof FILES)[DataFileName]][]) {
    let raw: unknown;
    try {
      raw = read(file);
    } catch (e) {
      errors.push(`${file}: cannot read (${(e as Error).message})`);
      continue;
    }
    const res = schema.safeParse(raw);
    if (!res.success) {
      for (const issue of res.error.issues.slice(0, 20)) errors.push(`${file}: ${issue.path.join(".") || "(root)"}: ${issue.message}`);
      continue;
    }
    parsed[file] = res.data;
    for (const { path, rec } of records(raw, "")) {
      count += 1;
      for (const key of ["source", "source_url", "last_verified"]) {
        if (!(key in rec)) errors.push(`${file}: ${path}: missing ${key}`);
      }
      if (rec.status === "needs_verification") unverified.push({ file, path, id: typeof rec.id === "string" ? rec.id : null });
    }
  }
  if (errors.length) return { errors, unverified, records: count };

  // ------------------------------------------------------------ cross-references
  const P = parsed as { [K in DataFileName]: import("zod").infer<(typeof FILES)[K]> };
  const drugIds = new Set(P["thiruvallur/drugs.json"].drugs.map((d) => d.id));
  const facilityIds = new Set(P["thiruvallur/facilities.json"].facilities.map((f) => f.id));
  const vaccineIds = new Set(P["thiruvallur/schedules.json"].vaccines.map((v) => v.id));
  const conditions = new Set(Object.keys(P["condition-map.json"].conditions));
  const dangerIds = new Set(P["thiruvallur/danger-signs.json"].groups.flatMap((g) => g.signs));
  const ruleIds = new Set(P["thiruvallur/schedules.json"].rules.map((r) => r.id));

  const uniq: [string, string[]][] = [
    ["drugs", [...P["thiruvallur/drugs.json"].drugs.map((d) => d.id)]],
    ["schemes", P["thiruvallur/schemes.json"].schemes.map((s) => s.id)],
    ["facilities", [...facilityIds]],
    ["schedule rules", P["thiruvallur/schedules.json"].rules.map((r) => r.id)],
    ["vaccines", P["thiruvallur/schedules.json"].vaccines.map((v) => v.id)],
    ["vital rules", P["thiruvallur/vital-rules.json"].rules.map((r) => r.id)],
    ["shorthand", P["rx-shorthand.json"].entries.map((e) => e.id)],
    ["dx", P["dx-abbreviations.json"].entries.map((e) => e.id)],
  ];
  for (const [what, ids] of uniq) for (const d of dupes(ids)) errors.push(`duplicate ${what} id: ${d}`);

  for (const e of P["condition-map.json"].entries) {
    if (!drugIds.has(e.drug)) errors.push(`condition-map.json: unknown drug ${e.drug}`);
    if (!conditions.has(e.condition)) errors.push(`condition-map.json: unknown condition ${e.condition}`);
  }
  for (const e of P["dx-abbreviations.json"].entries) {
    if (!conditions.has(e.condition)) errors.push(`dx-abbreviations.json: unknown condition ${e.condition}`);
  }
  for (const r of P["thiruvallur/schedules.json"].rules) {
    for (const item of r.items) if (!vaccineIds.has(item)) errors.push(`schedules.json: ${r.id}: unknown vaccine ${item}`);
    const anchors = [r.due.anchor, r.window_end?.anchor, r.until?.anchor].filter(Boolean) as string[];
    for (const a of anchors) if (a.startsWith("done:") && !ruleIds.has(a.slice(5))) errors.push(`schedules.json: ${r.id}: unknown rule in anchor ${a}`);
  }
  for (const s of P["thiruvallur/schemes.json"].schemes) {
    if (s.benefit.type === "service" && s.benefit.facility && !facilityIds.has(s.benefit.facility)) errors.push(`schemes.json: ${s.id}: unknown facility ${s.benefit.facility}`);
    if (s.benefit.type === "staged") {
      const sum = s.benefit.stages.reduce((a, st) => a + st.inr, 0);
      if (sum !== s.benefit.total_inr) errors.push(`schemes.json: ${s.id}: stages add up to ${sum}, not ${s.benefit.total_inr}`);
    }
  }
  for (const r of P["thiruvallur/vital-rules.json"].rules) {
    const signs = JSON.stringify(r.when).match(/"danger_signs_any":\[([^\]]*)\]/g) ?? [];
    for (const m of signs) for (const s of m.replace(/.*\[|\]/g, "").split(",").map((x) => x.replace(/"/g, ""))) {
      if (s && !dangerIds.has(s)) errors.push(`vital-rules.json: ${r.id}: unknown danger sign ${s}`);
    }
  }
  const demo = P["thiruvallur/demo-users.json"];
  const areaIds = new Set(demo.areas.map((a) => a.id));
  for (const a of demo.areas) for (const f of [a.sub_centre, a.phc]) if (!facilityIds.has(f)) errors.push(`demo-users.json: area ${a.id}: unknown facility ${f}`);
  for (const w of demo.workers) if (!areaIds.has(w.area)) errors.push(`demo-users.json: worker ${w.id}: unknown area ${w.area}`);
  for (const h of demo.households) {
    if (!areaIds.has(h.area)) errors.push(`demo-users.json: household ${h.id}: unknown area ${h.area}`);
    for (const m of h.members) {
      for (const c of m.conditions_known ?? []) if (!conditions.has(c)) errors.push(`demo-users.json: ${m.id}: unknown condition ${c}`);
      for (const c of m.completions ?? []) if (!ruleIds.has(c.rule)) errors.push(`demo-users.json: ${m.id}: unknown schedule rule ${c.rule}`);
      for (const st of m.scheme_stages ?? []) {
        const sc = P["thiruvallur/schemes.json"].schemes.find((x) => x.id === st.scheme);
        if (!sc || sc.benefit.type !== "staged" || !sc.benefit.stages.some((x) => x.n === st.stage)) errors.push(`demo-users.json: ${m.id}: unknown stage ${st.scheme} ${st.stage}`);
      }
    }
  }
  for (const d of dupes([...demo.workers.map((w) => w.login), ...demo.households.map((h) => h.login)])) errors.push(`demo-users.json: duplicate login ${d}`);

  return { errors, unverified, records: count };
}
