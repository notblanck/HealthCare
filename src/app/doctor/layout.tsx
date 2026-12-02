import { DeskShell } from "@/components/DeskShell";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function DoctorLayout({ children }: { children: React.ReactNode }) {
  const p = await requireRole("doctor");
  const supabase = await createClient();
  const { data } = await supabase.from("doctors").select("name, specialty, clinics(name)").eq("id", p.doctor_id!).single();
  const clinic = (data?.clinics as unknown as { name: string } | null)?.name ?? "";
  return (
    <DeskShell
      home="/doctor"
      who={data?.name ?? p.display_name}
      place={`${data?.specialty ?? ""} · ${clinic}`}
      nav={[
        { href: "/doctor", label: "Today" },
        { href: "/doctor/new", label: "New prescription" },
      ]}
    >
      {children}
    </DeskShell>
  );
}
