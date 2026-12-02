import { redirect } from "next/navigation";
import { AppShell, BENEFICIARY_NAV } from "@/components/AppShell";
import { requireRole } from "@/lib/auth";
import { loadHousehold } from "@/lib/household";

export default async function BeneficiaryLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole("beneficiary");
  const hh = await loadHousehold(profile.household_id!);
  if (!hh.members.some((m) => m.consent_at)) redirect("/consent");
  return (
    <AppShell home="/b" nav={BENEFICIARY_NAV}>
      {children}
    </AppShell>
  );
}
