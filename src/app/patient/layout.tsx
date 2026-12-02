import { AppShell, PATIENT_NAV } from "@/components/AppShell";
import { requireRole } from "@/lib/auth";

export default async function PatientLayout({ children }: { children: React.ReactNode }) {
  await requireRole("patient");
  return (
    <AppShell home="/patient" nav={PATIENT_NAV}>
      {children}
    </AppShell>
  );
}
