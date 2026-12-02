import { requireRole } from "@/lib/auth";
import { loadArea, WORKER_KIND } from "@/lib/household";
import { greeting, weekday } from "@/lib/format";
import { PersonaBadge, type Persona } from "@/components/Persona";
import { BeingChecked } from "@/components/DataStatus";
import { Building } from "@/components/Building";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata = { title: "Today" };

export default async function Today() {
  const profile = await requireRole("worker");
  const area = await loadArea(profile.worker_id!);
  const people = area.members.filter((m) => !m.name.startsWith("Test-"));
  const count = (p: Persona) => people.filter((m) => m.persona === p).length;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-[0.875rem] font-medium text-muted">{weekday()}</p>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.03em]">
          {greeting()}, {area.worker?.name}
        </h1>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-muted">
          {WORKER_KIND[area.worker?.kind ?? ""]} · {area.subCentre?.name}
          {area.subCentre && <BeingChecked status={area.subCentre.status} />}
        </p>
      </header>

      <section aria-label="People in your area" className="grid grid-cols-3 gap-2">
        {(["elder", "pregnant", "child"] as Persona[]).map((p) => (
          <div key={p} className="panel p-3">
            <p className="num text-[1.75rem] font-semibold leading-none">{count(p)}</p>
            <div className="mt-2">
              <PersonaBadge persona={p} />
            </div>
          </div>
        ))}
      </section>

      <Building what="Today’s visit list, ordered by priority flags" />
      <ComingSoon module="teleconsult" />
    </div>
  );
}
