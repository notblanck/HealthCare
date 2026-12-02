import Link from "next/link";
import { CalendarCheck, Check, Landmark, Pill, QrCode, ScanLine } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { loadHousehold } from "@/lib/household";
import { ageText, pregnancyWeeks } from "@/lib/members";
import { greeting, weekday } from "@/lib/format";
import { PersonaBadge } from "@/components/Persona";
import { ComingSoon } from "@/components/ComingSoon";
import { Building } from "@/components/Building";

export const metadata = { title: "Home" };

const ACTIONS = [
  { href: "/b/medicines", label: "Scan prescription", icon: ScanLine, cls: "bg-ink text-white" },
  { href: "/b/medicines", label: "My medicines", icon: Pill, cls: "bg-rx-soft text-rx" },
  { href: "/b/schemes", label: "Schemes", icon: Landmark, cls: "bg-accent-soft text-accent" },
  { href: "/b/checkups", label: "Checkups", icon: CalendarCheck, cls: "bg-pregnant-soft text-pregnant" },
];

export default async function Home({ searchParams }: { searchParams: Promise<{ consent?: string }> }) {
  const profile = await requireRole("beneficiary");
  const { consent } = await searchParams;
  const hh = await loadHousehold(profile.household_id!);
  const me = hh.members.find((m) => m.name === profile.display_name) ?? hh.members[0];
  const family = hh.members.filter((m) => !m.name.startsWith("Test-"));

  return (
    <div className="space-y-6">
      {consent && (
        <p role="status" className="rise flex items-center gap-2 rounded-xl bg-pos-soft px-4 py-3 font-medium text-pos">
          <Check className="size-5" aria-hidden /> Permission recorded. Welcome to Scripd.
        </p>
      )}
      <header>
        <p className="text-[0.875rem] font-medium text-muted">{weekday()}</p>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.03em]">
          {greeting()}, {me?.name}
        </h1>
      </header>

      <section aria-labelledby="family-h">
        <h2 id="family-h" className="sr-only">
          Family
        </h2>
        <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {family.map((m) => (
            <li key={m.id} className="panel min-w-[9.5rem] shrink-0 p-3">
              <p className="font-semibold">{m.name}</p>
              <p className="text-[0.875rem] text-muted">
                {m.persona === "pregnant" ? `${pregnancyWeeks(m.lmp_date, hh.today)} weeks pregnant` : ageText(m, hh.today)}
              </p>
              <div className="mt-2">
                <PersonaBadge persona={m.persona} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <nav aria-label="Main actions" className="grid grid-cols-4 gap-2">
        {ACTIONS.map(({ href, label, icon: Icon, cls }) => (
          <Link key={label} href={href} className="flex min-h-[104px] flex-col items-center gap-2 rounded-2xl p-1 text-center text-[0.8125rem] font-semibold leading-tight hover:bg-ink/[0.03]">
            <span className={`grid size-14 place-items-center rounded-full ${cls}`}>
              <Icon className="size-6" aria-hidden />
            </span>
            {label}
          </Link>
        ))}
      </nav>

      <Building what="Today’s medicines and “What to do now”" />

      <Link href="/b/family" className="btn btn-secondary w-full">
        <QrCode className="size-5" aria-hidden /> Show my health QR
      </Link>

      <div className="space-y-2">
        <ComingSoon module="teleconsult" />
        <ComingSoon module="voice_assistant" />
      </div>
    </div>
  );
}
