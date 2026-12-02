"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { transcribePrescription, visionConfigured } from "@/lib/read-rx";
import { decodePrescription, DECODER_VERSION, DICT } from "@/lib/rx/server";
import { isSensitive } from "@/lib/rx/decode";
import { toPreview, type Preview } from "@/lib/rx/preview";
import { slotTime, SLOTS } from "@/lib/schedule";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

const MAX_IMAGE = 1_400_000;
const Text = z.string().trim().min(3, "Type or scan the prescription first").max(4000);

/** Photo → text, exactly as written (the AI does not interpret anything). */
export async function transcribePhoto(dataUrl: string): Promise<Result<{ text: string }>> {
  await requireRole("beneficiary");
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m || m[2].length > MAX_IMAGE) return { ok: false, error: "Use a JPEG or PNG photo under 1 MB." };
  if (!visionConfigured()) return { ok: false, error: "Reading photos is not set up on this server. Type the prescription instead." };
  try {
    const t = await transcribePrescription(m[1], m[2]);
    console.info("transcribePhoto: transcribed by", t.model);
    if (!t.readable) return { ok: false, error: "Couldn’t find a prescription in that photo. Try again in good light, with the whole slip in view." };
    return { ok: true, data: { text: t.lines.join("\n") } };
  } catch (e) {
    console.error("transcribePhoto", e);
    return { ok: false, error: "Couldn’t read the photo right now. Try again, or type the prescription." };
  }
}

/** Decodes on the server with the reviewed dictionaries (nothing is saved). */
export async function previewPrescription(text: string): Promise<Result<Preview>> {
  await requireRole("beneficiary");
  const t = Text.safeParse(text);
  if (!t.success) return { ok: false, error: t.error.issues[0].message };
  const p = toPreview(decodePrescription(t.data));
  if (p.lines.length === 0) return { ok: false, error: "No medicines found. Each medicine should be on its own line, like “Tab Metformin 500 1-0-1 A/F x30d”." };
  return { ok: true, data: p };
}

/**
 * Saves the prescription. The text is decoded again here, so what is stored
 * comes from the dictionaries, not from anything the phone sends back.
 */
export async function savePrescription(input: { memberId: string; text: string; source: "photo" | "typed" }): Promise<Result<{ rxId: string; times: string[]; scheduled: number; review: number; sensitive: boolean }>> {
  await requireRole("beneficiary");
  const p = z.object({ memberId: z.uuid(), text: Text, source: z.enum(["photo", "typed"]) }).safeParse(input);
  if (!p.success) return { ok: false, error: "Something is missing. Try again." };
  const d = decodePrescription(p.data.text);
  if (d.medicines.length === 0) return { ok: false, error: "No medicines found." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_member_prescription", {
    p: {
      member_id: p.data.memberId,
      source: p.data.source,
      raw_text: p.data.text,
      diagnosis_written: d.diagnosis?.raw ?? null,
      decoder_version: DECODER_VERSION,
      items: d.medicines.map((m) => ({
        name: m.drug?.generic ?? m.raw,
        strength: m.strength,
        form: m.form,
        dose: m.dose,
        morning: m.pattern?.morning ?? 0,
        afternoon: m.pattern?.noon ?? 0,
        night: m.pattern?.night ?? 0,
        sos: m.sos,
        food: m.food,
        days: m.days,
        purpose: m.drug?.use ?? null,
        raw_line: m.raw,
        drug_key: m.status === "matched" ? m.drug?.id : null,
        confidence: m.confidence,
        needs_review: m.status !== "matched",
        sensitive: isSensitive(m, DICT),
      })),
      conditions: d.conditions,
    },
  });
  if (error) return { ok: false, error: error.message };
  const matched = d.medicines.filter((m) => m.status === "matched");
  const times = new Set<string>();
  for (const m of matched) for (const s of SLOTS) if ((s === "afternoon" ? m.pattern?.noon : m.pattern?.[s]) ?? 0) times.add(slotTime(s, m.food));
  revalidatePath("/b", "layout");
  return {
    ok: true,
    data: {
      rxId: data as string,
      times: [...times].sort(),
      scheduled: matched.length,
      review: d.medicines.length - matched.length,
      sensitive: matched.some((m) => isSensitive(m, DICT)) || d.conditions.some((c) => c.sensitive),
    },
  };
}

const LogSchema = z.object({ itemId: z.uuid(), day: z.iso.date(), slot: z.enum(["morning", "afternoon", "night", "sos"]), status: z.enum(["taken", "skipped"]).nullable() });

export async function logMemberDose(input: z.infer<typeof LogSchema>): Promise<{ ok: true; data: null } | { ok: false; error: string }> {
  await requireRole("beneficiary");
  const p = LogSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "Invalid dose" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("log_dose", { p_item: p.data.itemId, p_on: p.data.day, p_slot: p.data.slot, p_status: p.data.status });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/b");
  return { ok: true, data: null };
}

/** "Something looks wrong?" → a task for the family's health worker. */
export async function flagPrescription(rxId: string, note: string): Promise<Result<null>> {
  await requireRole("beneficiary");
  const p = z.object({ rxId: z.uuid(), note: z.string().max(300) }).safeParse({ rxId, note });
  if (!p.success) return { ok: false, error: "Invalid request" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("flag_prescription", { p_rx: p.data.rxId, p_note: p.data.note });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/b/medicines");
  return { ok: true, data: null };
}
