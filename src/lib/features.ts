import { features } from "@/data";

export type ModuleId = "doctor_erx" | "abha" | "programme_sync" | "cmchis_card" | "teleconsult" | "payments" | "voice_assistant" | "district_picker";

/** Phase 2 modules (PRD §9). Each has its entry point in the UI from M1, shown as "Coming soon" until its flag is on. */
export function moduleInfo(id: ModuleId) {
  const m = features.modules[id];
  if (!m) throw new Error(`unknown module ${id}`);
  return m;
}

export const isEnabled = (id: ModuleId) => moduleInfo(id).enabled;
