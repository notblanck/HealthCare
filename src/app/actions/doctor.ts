"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";

export type PatientHit = {
  id: string;
  name: string;
  sex: "F" | "M" | "O";
  age: number;
  phone_last4: string;
  home_digipin: string | null;
  allergies: string[];
  conditions: string[];
  caregiver_note: string | null;
};

export async function findPatients(q: string): Promise<PatientHit[]> {
  await requireRole("doctor");
  const query = z.string().trim().min(2).max(40).safeParse(q);
  if (!query.success) return [];
  const supabase = await createClient();
  const { data } = await supabase.rpc("find_patients", { p_q: query.data });
  return (data ?? []) as PatientHit[];
}

const Line = z.object({
  medicine_id: z.uuid().nullable(),
  name: z.string().trim().min(1).max(80),
  strength: z.string().max(40).nullable(),
  form: z.string().max(20),
  dose: z.string().trim().min(1).max(40),
  morning: z.number().min(0).max(4),
  afternoon: z.number().min(0).max(4),
  night: z.number().min(0).max(4),
  sos: z.boolean(),
  food: z.enum(["before", "after", "with", "empty", "any"]),
  days: z.number().int().min(1).max(365).nullable(),
  instructions: z.string().max(200).nullable(),
});

const RxInput = z.object({
  patient_id: z.uuid(),
  diagnosis: z.string().max(200),
  advice: z.string().max(600),
  tests: z.array(z.string().max(80)).max(10),
  follow_up_on: z.iso.date().nullable(),
  follow_up_note: z.string().max(200),
  items: z.array(Line).min(1).max(15),
});
export type RxInput = z.infer<typeof RxInput>;

export async function issuePrescription(input: RxInput): Promise<{ ok: true; code: string } | { ok: false; error: string }> {
  await requireRole("doctor");
  const p = RxInput.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Check the prescription" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("issue_prescription", { p: p.data });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/doctor");
  return { ok: true, code: data as string };
}
