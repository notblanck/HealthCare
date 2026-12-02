import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..", "supabase");
const MIGRATIONS = join(ROOT, "migrations");

/** Minimal stand-ins for the bits of Supabase that the migrations depend on. */
const SUPABASE_STUBS = /* sql */ `
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  end $$;
  create schema if not exists auth;
  create table if not exists auth.users (id uuid primary key, email text);
  create or replace function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth to authenticated, anon;
  grant execute on function auth.uid() to authenticated, anon;
`;

/** Fresh in-memory Postgres with every migration and the demo seed applied. */
export async function seededDb() {
  const db = new PGlite();
  await db.exec(SUPABASE_STUBS);
  for (const f of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
    try {
      await db.exec(readFileSync(join(MIGRATIONS, f), "utf8"));
    } catch (e) {
      throw new Error(`migration ${f} failed: ${(e as Error).message}`);
    }
  }
  await db.exec(readFileSync(join(ROOT, "seed.sql"), "utf8"));
  await db.exec(readFileSync(join(ROOT, "seed-thiruvallur.sql"), "utf8"));
  return db;
}

/**
 * Run statements as a demo login: sets the JWT subject that auth.uid() reads
 * and switches to the `authenticated` role so Row Level Security applies.
 */
export async function as<T>(db: PGlite, email: string | null, fn: () => Promise<T>): Promise<T> {
  let uid = "";
  if (email) {
    const r = await db.query<{ id: string }>(`select id from auth.users where email = $1`, [email]);
    if (!r.rows[0]) throw new Error(`no demo user ${email}`);
    uid = r.rows[0].id;
  }
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid]);
  await db.exec(`set role authenticated`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role`);
    await db.query(`select set_config('request.jwt.claim.sub', '', false)`);
  }
}

export const one = async <T>(db: PGlite, sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];
