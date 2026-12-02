import { DeskShell } from "@/components/DeskShell";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function PharmacyLayout({ children }: { children: React.ReactNode }) {
  const p = await requireRole("pharmacy");
  const supabase = await createClient();
  const { data } = await supabase.from("pharmacies").select("name, address").eq("id", p.pharmacy_id!).single();
  return (
    <DeskShell
      home="/pharmacy"
      who={data?.name ?? p.display_name}
      place={data?.address ?? ""}
      nav={[
        { href: "/pharmacy", label: "Orders" },
        { href: "/pharmacy/scan", label: "Scan prescription" },
      ]}
    >
      {children}
    </DeskShell>
  );
}
