import type { Item } from "./schedule";

export type RxItem = Item & { position: number; medicine_id: string | null; total: number; dispensed: number };

export type RxOrder = {
  id: string;
  code: string;
  mode: "delivery" | "pickup";
  status: string;
  placed_at: string;
  updated_at: string;
  deliver_digipin: string | null;
  pharmacy: string;
  pharmacy_id: string;
  pharmacy_digipin: string;
  pharmacy_phone: string | null;
};

export type RxView = {
  viewer: "patient" | "doctor" | "pharmacy";
  rx: {
    id: string;
    code: string;
    patient_id: string;
    doctor_name: string;
    doctor_meta: string | null;
    clinic_name: string | null;
    issued_on: string;
    diagnosis: string | null;
    advice: string | null;
    tests: string[];
    follow_up_on: string | null;
    follow_up_note: string | null;
    source: "e_rx" | "scanned";
    verified: boolean;
    received_at: string | null;
    created_at: string;
  };
  patient: {
    name: string;
    sex: string;
    age: number;
    allergies: string[];
    conditions: string[];
    caregiver_note: string | null;
    home_digipin: string | null;
    phone_last4: string;
  };
  clinic: { name: string; address: string; phone: string | null; hours: string | null; digipin: string; lat: number; lng: number } | null;
  items: RxItem[];
  orders: RxOrder[];
};

export function normRxView(v: RxView): RxView {
  return {
    ...v,
    items: v.items.map((i) => ({ ...i, morning: Number(i.morning), afternoon: Number(i.afternoon), night: Number(i.night), total: Number(i.total), dispensed: Number(i.dispensed) })),
  };
}

export const SEX = { F: "Female", M: "Male", O: "Other" } as Record<string, string>;
