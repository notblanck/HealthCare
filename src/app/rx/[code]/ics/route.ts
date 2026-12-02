import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { normaliseRxCode } from "@/lib/rx";
import { normRxView, type RxView } from "@/lib/rx-types";
import { buildIcs } from "@/lib/ics";
import { istToday } from "@/lib/schedule";

/** Calendar file with a reminder for every dose and the follow-up visit (patient only). */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = normaliseRxCode((await params).code);
  if (!code) return new NextResponse("Not found", { status: 404 });
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_rx", { p_code: code });
  if (!data || (data as RxView).viewer !== "patient") return new NextResponse("Not found", { status: 404 });
  const v = normRxView(data as RxView);
  const ics = buildIcs(
    {
      code: v.rx.code,
      doctor_name: v.rx.doctor_name,
      clinic_name: v.rx.clinic_name,
      follow_up_on: v.rx.follow_up_on,
      follow_up_note: v.rx.follow_up_note,
      clinic_address: v.clinic?.address,
      clinic_digipin: v.clinic?.digipin,
    },
    v.items,
    { today: istToday() },
  );
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="scripd-${code}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
