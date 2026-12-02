import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { buildIcs } from "@/lib/ics";
import { istToday, type Item } from "@/lib/schedule";

/** Calendar file with a daily reminder for each decoded medicine (family logins; RLS limits it to their own members). */
export async function GET(_req: Request, { params }: { params: Promise<{ rx: string }> }) {
  const { rx } = await params;
  const profile = await getProfile();
  if (profile?.role !== "beneficiary" || !z.uuid().safeParse(rx).success) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data } = await supabase
    .from("prescriptions")
    .select("id, code, patients(name), prescription_items(*)")
    .eq("id", rx)
    .maybeSingle();
  if (!data) return new NextResponse("Not found", { status: 404 });
  const items = (data.prescription_items as (Item & { needs_review: boolean })[])
    .filter((i) => !i.needs_review)
    .map((i) => ({ ...i, morning: Number(i.morning), afternoon: Number(i.afternoon), night: Number(i.night) }));
  const who = (data.patients as unknown as { name: string } | null)?.name ?? "family member";
  const ics = buildIcs({ code: data.code, doctor_name: `the prescription for ${who}`, clinic_name: null, follow_up_on: null, follow_up_note: null }, items, { today: istToday() });
  return new NextResponse(ics, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="scripd-${who.toLowerCase().replace(/\W+/g, "-")}.ics"`, "Cache-Control": "private, no-store" },
  });
}
