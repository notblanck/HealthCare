"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { HOME, type Role } from "@/lib/auth";

const SignInSchema = z.object({
  email: z.string().email().max(120).endsWith("@scripd.example"),
  pin: z.string().regex(/^\d{4,8}$/),
});

// only a prescription page may be the destination after sign-in (no open redirect)
const NEXT_RE = /^\/rx\/[2-9A-HJ-NP-Z]{8}$/;

export async function signIn(input: { email: string; pin: string; next?: string | null }): Promise<{ ok: false; error: string } | never> {
  const parsed = SignInSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.pin });
  if (error || !data.user) return { ok: false, error: "wrong_pin" };
  const { data: profile } = await supabase.from("profiles").select("role").eq("user_id", data.user.id).single();
  redirect(input.next && NEXT_RE.test(input.next) ? input.next : HOME[(profile?.role as Role) ?? "patient"]);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
