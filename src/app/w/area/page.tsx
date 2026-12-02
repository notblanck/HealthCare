import { requireRole } from "@/lib/auth";
import { loadArea } from "@/lib/household";
import { ageText, pregnancyWeeks } from "@/lib/members";
import { PersonaBadge } from "@/components/Persona";
import { Building } from "@/components/Building";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata = { title: "My area" };

export default async function Area() {
  const profile = await requireRole("worker");
  const area = await loadArea(profile.worker_id!);
  const people = area.members.filter((m) => !m.name.startsWith("Test-"));

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-[1.5rem] font-semibold tracking-[-0.03em]">My area</h1>
        <p className="text-muted">
          {area.block} · {people.length} people
        </p>
      </header>

      <section aria-labelledby="register-h">
        <h2 id="register-h" className="mb-2 font-semibold">
          Register
        </h2>
        <ul className="panel rows overflow-hidden">
          {people.map((m) => (
            <li key={m.id} className="flex min-h-16 items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{m.name}</p>
                <p className="text-[0.875rem] text-muted">
                  {m.persona === "pregnant" ? `${pregnancyWeeks(m.lmp_date, area.today)} weeks pregnant` : ageText(m, area.today)} · {m.households.village}
                </p>
              </div>
              <PersonaBadge persona={m.persona} />
            </li>
          ))}
        </ul>
      </section>

      <Building what="Coverage (4+ ANC, readings in the last 6 months, vaccines overdue) and scheme follow-ups" />
      <ComingSoon module="programme_sync" />
    </div>
  );
}
