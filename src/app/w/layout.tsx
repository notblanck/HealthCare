import { AppShell, WORKER_NAV } from "@/components/AppShell";
import { requireRole } from "@/lib/auth";

export default async function WorkerLayout({ children }: { children: React.ReactNode }) {
  await requireRole("worker");
  return (
    <AppShell home="/w" nav={WORKER_NAV}>
      {children}
    </AppShell>
  );
}
