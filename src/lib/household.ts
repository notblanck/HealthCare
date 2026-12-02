import "server-only";
import { cache } from "react";
import { createClient } from "./supabase/server";
import { istToday } from "./schedule";
import { facilityById } from "@/data";
import type { Member } from "./members";

export const CONSENT_VERSION = "v1-2026-12";

const MEMBER_COLS = "id, name, sex, persona, dob, birth_year, lmp_date, edd, obstetric, abha_last4, rch_last4, cmchis_last4, qr_token, consent_at";

/** The signed-in family's household, members, area and health worker (RLS: only their own). */
export const loadHousehold = cache(async (householdId: string) => {
  const supabase = await createClient();
  const [{ data: hh }, { data: members }] = await Promise.all([
    supabase
      .from("households")
      .select("id, village, area_id, cmchis_card, pmjay_eligible, bpl_income, farmer_registered, areas(key, sub_centre_key, phc_key, block), workers!households_assigned_worker_id_fkey(name, kind)")
      .eq("id", householdId)
      .single(),
    supabase.from("patients").select(MEMBER_COLS).eq("household_id", householdId).order("dob", { ascending: true }),
  ]);
  const area = hh?.areas as unknown as { key: string; sub_centre_key: string; phc_key: string; block: string } | null;
  const worker = hh?.workers as unknown as { name: string; kind: string } | null;
  return {
    today: istToday(),
    village: hh?.village ?? "",
    flags: {
      cmchis_card: (hh?.cmchis_card ?? null) as boolean | null,
      pmjay_eligible: (hh?.pmjay_eligible ?? null) as boolean | null,
      bpl_income: (hh?.bpl_income ?? null) as boolean | null,
      farmer_registered: (hh?.farmer_registered ?? null) as boolean | null,
    },
    members: (members ?? []) as Member[],
    worker,
    subCentre: area ? facilityById(area.sub_centre_key) : null,
    phc: area ? facilityById(area.phc_key) : null,
  };
});

/** Everyone in the worker's area (RLS: only her area). */
export const loadArea = cache(async (workerId: string) => {
  const supabase = await createClient();
  const { data: w } = await supabase.from("workers").select("name, kind, areas(key, sub_centre_key, phc_key, block)").eq("id", workerId).single();
  const { data: rows } = await supabase
    .from("patients")
    .select(`${MEMBER_COLS}, households!inner(id, village)`)
    .not("household_id", "is", null)
    .order("name");
  const area = w?.areas as unknown as { sub_centre_key: string; phc_key: string; block: string } | null;
  return {
    today: istToday(),
    worker: w ? { name: w.name as string, kind: w.kind as string } : null,
    block: area?.block ?? "",
    subCentre: area ? facilityById(area.sub_centre_key) : null,
    phc: area ? facilityById(area.phc_key) : null,
    members: (rows ?? []) as unknown as (Member & { households: { id: string; village: string } })[],
  };
});

export const WORKER_KIND: Record<string, string> = { vhn: "Village Health Nurse", asha: "ASHA worker", mtm_nurse: "MTM nurse", anganwadi: "Anganwadi worker" };
