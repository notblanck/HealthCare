import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "./supabase/server";

export type Role = "beneficiary" | "worker" | "patient" | "doctor" | "pharmacy";

export type Profile = {
  user_id: string;
  role: Role;
  display_name: string;
  patient_id: string | null;
  doctor_id: string | null;
  pharmacy_id: string | null;
  household_id: string | null;
  worker_id: string | null;
};

export const HOME: Record<Role, string> = {
  beneficiary: "/b",
  worker: "/w",
  patient: "/patient",
  doctor: "/doctor",
  pharmacy: "/pharmacy",
};

export const ROLE_LABEL: Record<Role, string> = { beneficiary: "Family", worker: "Health worker", patient: "Patient", doctor: "Doctor", pharmacy: "Pharmacy" };

/** The signed-in user's profile (or null). Cached per request. */
export const getProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return null;
  const { data } = await supabase.from("profiles").select("*").eq("user_id", uid).maybeSingle();
  return (data as Profile) ?? null;
});

export async function requireRole(role: Role) {
  const p = await getProfile();
  if (!p) redirect("/login");
  if (p.role !== role) redirect(HOME[p.role]);
  return p;
}
