"use server";
import { z } from "zod";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import type { TextSize, VoiceRate } from "@/lib/display";

/** "Ask my VHN" about a scheme or a checkup → a task on the health worker's list. */
export async function askVhn(memberId: string, topic: "scheme" | "checkup", text: string): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireRole("beneficiary");
  const p = z.object({ memberId: z.uuid(), topic: z.enum(["scheme", "checkup"]), text: z.string().max(300) }).safeParse({ memberId, topic, text });
  if (!p.success) return { ok: false, error: "Invalid request" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("ask_worker", { p_member: p.data.memberId, p_topic: p.data.topic, p_text: p.data.text });
  return error ? { ok: false, error: error.message } : { ok: true };
}

/** Erase the family's records and login (DPDP Act 2023; PRD guardrail 12). */
export async function deleteFamilyData(confirm: string): Promise<{ ok: false; error: string } | never> {
  await requireRole("beneficiary");
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_family_data", { p_confirm: confirm.trim() });
  if (error) return { ok: false, error: error.message === "type DELETE to confirm" ? "Type DELETE in capital letters to confirm." : error.message };
  await supabase.auth.signOut();
  redirect("/login?erased=1");
}

/** Text size and read-aloud speed, kept in cookies on this phone only. */
export async function saveDisplaySettings(input: { textSize: TextSize; voiceRate: VoiceRate }) {
  const p = z.object({ textSize: z.enum(["normal", "large", "larger"]), voiceRate: z.enum(["normal", "slow"]) }).safeParse(input);
  if (!p.success) return;
  const jar = await cookies();
  const opts = { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" as const };
  jar.set("scripd_text", p.data.textSize, opts);
  jar.set("scripd_voice", p.data.voiceRate, opts);
  revalidatePath("/", "layout");
}
