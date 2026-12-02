import "server-only";
import { createClient } from "./supabase/server";
import { addDays, istToday, type DoseLog, type Item } from "./schedule";

export type RxRow = {
  id: string;
  code: string;
  doctor_name: string;
  doctor_meta: string | null;
  clinic_name: string | null;
  clinic_id: string | null;
  issued_on: string;
  diagnosis: string | null;
  follow_up_on: string | null;
  follow_up_note: string | null;
  source: "e_rx" | "scanned";
  verified: boolean;
  received_at: string | null;
  tests: string[];
  prescription_items: Item[];
};

export type Patient = {
  id: string;
  name: string;
  sex: string;
  birth_year: number;
  phone: string;
  blood_group: string | null;
  allergies: string[];
  conditions: string[];
  emergency_name: string | null;
  emergency_phone: string | null;
  caregiver_note: string | null;
  home_address: string | null;
  home_lat: number | null;
  home_lng: number | null;
  home_digipin: string | null;
};

export type Clinic = { id: string; name: string; address: string; phone: string | null; hours: string | null; lat: number; lng: number; digipin: string };

export type OrderRow = {
  id: string;
  code: string;
  rx_id: string;
  mode: "delivery" | "pickup";
  status: string;
  placed_at: string;
  updated_at: string;
  deliver_digipin: string | null;
  pharmacies: { name: string; phone: string | null; digipin: string } | null;
};

/** Everything the patient app needs, read as the signed-in patient (RLS applies). */
export async function loadPatient(patientId: string, logDays = 35) {
  const supabase = await createClient();
  const today = istToday();
  const [pt, rx, logs, orders, clinics] = await Promise.all([
    supabase.from("patients").select("*").eq("id", patientId).single(),
    supabase
      .from("prescriptions")
      .select("id, code, doctor_name, doctor_meta, clinic_name, clinic_id, issued_on, diagnosis, follow_up_on, follow_up_note, source, verified, received_at, tests, prescription_items(*)")
      .eq("patient_id", patientId)
      .order("issued_on", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("dose_logs").select("item_id, dose_on, slot, status").eq("patient_id", patientId).gte("dose_on", addDays(today, -logDays)),
    supabase
      .from("pharmacy_orders")
      .select("id, code, rx_id, mode, status, placed_at, updated_at, deliver_digipin, pharmacies(name, phone, digipin)")
      .eq("patient_id", patientId)
      .order("placed_at", { ascending: false }),
    supabase.from("clinics").select("id, name, address, phone, hours, lat, lng, digipin"),
  ]);
  const prescriptions = ((rx.data ?? []) as RxRow[]).map((r) => ({
    ...r,
    prescription_items: [...r.prescription_items].sort((a, b) => (a as unknown as { position: number }).position - (b as unknown as { position: number }).position).map(normItem),
  }));
  return {
    today,
    patient: pt.data as Patient,
    prescriptions,
    logs: (logs.data ?? []) as DoseLog[],
    orders: (orders.data ?? []) as unknown as OrderRow[],
    clinics: new Map(((clinics.data ?? []) as Clinic[]).map((c) => [c.id, c])),
  };
}

/** numeric columns arrive as strings from PostgREST */
export function normItem(i: Item): Item {
  return { ...i, morning: Number(i.morning), afternoon: Number(i.afternoon), night: Number(i.night) };
}

export const ORDER_STATUS: Record<string, { label: string; tone: "neutral" | "warn" | "accent" | "pos" | "neg" }> = {
  placed: { label: "Order placed", tone: "warn" },
  packed: { label: "Packed", tone: "accent" },
  out_for_delivery: { label: "Out for delivery", tone: "accent" },
  delivered: { label: "Delivered", tone: "pos" },
  picked_up: { label: "Picked up", tone: "pos" },
  cancelled: { label: "Cancelled", tone: "neg" },
};
