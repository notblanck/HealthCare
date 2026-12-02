"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { CONSENT_VERSION } from "@/lib/household";

export async function answerConsent(agreed: boolean): Promise<{ ok: false; error: string } | never> {
  await requireRole("beneficiary");
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_consent", { p_scope: "first_use", p_version: CONSENT_VERSION, p_agreed: agreed });
  if (error) return { ok: false, error: error.message };
  redirect(agreed ? "/b?consent=1" : "/consent?declined=1");
}
