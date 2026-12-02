"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import { RX_CODE_RE } from "@/lib/rx";

export async function dispense(code: string, items: { item_id: string; qty: number }[]): Promise<{ ok: true; lines: number } | { ok: false; error: string }> {
  await requireRole("pharmacy");
  const p = z
    .object({ code: z.string().regex(RX_CODE_RE), items: z.array(z.object({ item_id: z.uuid(), qty: z.number().min(0).max(999) })).max(15) })
    .safeParse({ code, items });
  if (!p.success) return { ok: false, error: "Check the quantities" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("dispense", { p_code: p.data.code, p_items: p.data.items.filter((i) => i.qty > 0) });
  if (error) return { ok: false, error: error.message };
  revalidatePath(`/rx/${p.data.code}`);
  revalidatePath("/pharmacy");
  return { ok: true, lines: data as number };
}

const STATUSES = ["packed", "out_for_delivery", "delivered", "picked_up", "cancelled"] as const;

export async function setOrderStatus(orderId: string, status: (typeof STATUSES)[number]): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireRole("pharmacy");
  const p = z.object({ orderId: z.uuid(), status: z.enum(STATUSES) }).safeParse({ orderId, status });
  if (!p.success) return { ok: false, error: "Invalid status" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_order_status", { p_order: p.data.orderId, p_status: p.data.status });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/pharmacy");
  return { ok: true };
}
