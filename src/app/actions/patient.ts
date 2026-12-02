"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { generateText, Output } from "ai";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { Extracted, type ExtractedRx } from "@/lib/extract";
import { RX_CODE_RE } from "@/lib/rx";
import { istToday } from "@/lib/schedule";

type Result<T = null> = { ok: true; data: T } | { ok: false; error: string; hint?: string };

const Code = z.string().regex(RX_CODE_RE);

function fail(e: { message: string; hint?: string | null } | null): { ok: false; error: string; hint?: string } {
  return { ok: false, error: e?.message ?? "Something went wrong", hint: e?.hint ?? undefined };
}

export async function receivePrescription(code: string): Promise<Result<{ first: boolean }>> {
  await requireRole("patient");
  if (!Code.safeParse(code).success) return { ok: false, error: "Not a prescription code" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("receive_prescription", { p_code: code });
  if (error) return fail(error);
  revalidatePath("/patient");
  return { ok: true, data: { first: Boolean(data) } };
}

const LogSchema = z.object({
  itemId: z.uuid(),
  day: z.iso.date(),
  slot: z.enum(["morning", "afternoon", "night", "sos"]),
  status: z.enum(["taken", "skipped"]).nullable(),
});

export async function logDose(input: z.infer<typeof LogSchema>): Promise<Result> {
  await requireRole("patient");
  const p = LogSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Invalid dose" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("log_dose", { p_item: p.data.itemId, p_on: p.data.day, p_slot: p.data.slot, p_status: p.data.status });
  if (error) return fail(error);
  revalidatePath("/patient");
  return { ok: true, data: null };
}

export async function placeOrder(input: { code: string; pharmacyId: string; mode: "delivery" | "pickup" }): Promise<Result<{ order: string }>> {
  await requireRole("patient");
  const p = z.object({ code: Code, pharmacyId: z.uuid(), mode: z.enum(["delivery", "pickup"]) }).safeParse(input);
  if (!p.success) return { ok: false, error: "Invalid order" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("place_order", { p_code: p.data.code, p_pharmacy: p.data.pharmacyId, p_mode: p.data.mode });
  if (error) return fail(error);
  revalidatePath(`/rx/${p.data.code}`);
  return { ok: true, data: { order: data as string } };
}

export async function setHome(input: { lat: number; lng: number; address: string }): Promise<Result<{ digipin: string }>> {
  await requireRole("patient");
  const p = z.object({ lat: z.number().min(2.5).max(38.5), lng: z.number().min(63.5).max(99.5), address: z.string().max(200) }).safeParse(input);
  if (!p.success) return { ok: false, error: "That location is outside India's DIGIPIN area" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_home", { p_lat: p.data.lat, p_lng: p.data.lng, p_address: p.data.address });
  if (error) return fail(error);
  revalidatePath("/patient/card");
  return { ok: true, data: { digipin: data as string } };
}

// ---------------------------------------------------------------- paper prescriptions (AI)
const MAX_IMAGE = 1_400_000; // base64 chars, ~1 MB jpeg after phone-side compression

/**
 * Reads a photo of a paper prescription with a vision model through Vercel AI
 * Gateway. Nothing is saved here: the patient reviews and corrects the result
 * first, and it is stored as "read by AI, not verified".
 */
export async function readPrescriptionPhoto(dataUrl: string): Promise<Result<ExtractedRx>> {
  await requireRole("patient");
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m || m[2].length > MAX_IMAGE) return { ok: false, error: "Use a JPEG or PNG photo under 1 MB" };
  if (!process.env.AI_GATEWAY_API_KEY && !process.env.VERCEL_OIDC_TOKEN && !process.env.VERCEL) {
    return { ok: false, error: "Reading photos needs AI Gateway, which is not configured on this server.", hint: "no_ai" };
  }
  try {
    const { output } = await generateText({
      model: process.env.SCRIPD_VISION_MODEL ?? "anthropic/claude-sonnet-5.5",
      output: Output.object({ schema: Extracted }),
      temperature: 0,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(60_000),
      system: [
        "You read Indian doctors' prescriptions (printed or handwritten) and transcribe them exactly.",
        "Rules:",
        "- Transcribe only what is written. Never invent a medicine, dose or duration. If unsure, set uncertain=true and give your best reading.",
        "- Dose patterns like 1-0-1, 1-1-1, 0-0-1, ½-0-½ are morning-afternoon-night. 'OD' = once daily morning, 'BD' = 1-0-1, 'TDS' = 1-1-1, 'HS' = at night, 'SOS'/'PRN' = only when needed.",
        "- 'AC' or 'before food' = before; 'PC' or 'after food' = after.",
        "- Durations: 'x 5 days' = 5, '1 wk' = 7, '1 month' = 30. Continue / long-term = null.",
        "- Brand names: keep the generic name if printed; otherwise write the brand as written.",
        `- Today is ${istToday()} (India). Use it only to resolve 'review after N days' when the prescription date is missing.`,
        "- If the image is not a prescription, set readable=false and items=[].",
      ].join("\n"),
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "Read this prescription." },
            { type: "file", mediaType: m[1], data: m[2] },
          ],
        },
      ],
    });
    if (!output.readable || output.items.length === 0) {
      return { ok: false, error: "Couldn’t find medicines in that photo. Try again in good light, with the whole slip in view." };
    }
    return { ok: true, data: output };
  } catch (e) {
    console.error("readPrescriptionPhoto", e);
    return { ok: false, error: "Couldn’t read the photo right now. Try again, or type the code from a Scripd slip." };
  }
}

export async function saveScannedPrescription(rx: ExtractedRx): Promise<Result<{ code: string }>> {
  await requireRole("patient");
  const p = Extracted.safeParse(rx);
  if (!p.success || p.data.items.length === 0) return { ok: false, error: "Add at least one medicine" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_scanned_prescription", { p: p.data });
  if (error) return fail(error);
  revalidatePath("/patient");
  return { ok: true, data: { code: data as string } };
}
