import { Phone } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { loadHousehold, WORKER_KIND } from "@/lib/household";
import { ageText, masked, pregnancyWeeks } from "@/lib/members";
import { PersonaBadge } from "@/components/Persona";
import { ComingSoon } from "@/components/ComingSoon";
import { Building } from "@/components/Building";
import { BeingChecked } from "@/components/DataStatus";

export const metadata = { title: "Family" };

export default async function Family() {
  const profile = await requireRole("beneficiary");
  const hh = await loadHousehold(profile.household_id!);
  // the test member exists only for the sensitive-condition check and never shows on the family view
  const family = hh.members.filter((m) => !m.name.startsWith("Test-"));

  return (
    <div className="space-y-5">
      <h1 className="text-[1.5rem] font-semibold tracking-[-0.03em]">Family</h1>

      <ul className="space-y-3">
        {family.map((m) => (
          <li key={m.id} className="panel p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[1.125rem] font-semibold">{m.name}</p>
                <p className="text-muted">
                  {ageText(m, hh.today)}
                  {m.persona === "pregnant" && ` · ${pregnancyWeeks(m.lmp_date, hh.today)} weeks pregnant`}
                </p>
              </div>
              <PersonaBadge persona={m.persona} />
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-sunken p-3 text-[0.875rem]">
              <div>
                <dt className="text-muted">ABHA</dt>
                <dd className="num font-medium">{masked(m.abha_last4)}</dd>
              </div>
              <div>
                <dt className="text-muted">RCH / PICME</dt>
                <dd className="num font-medium">{masked(m.rch_last4)}</dd>
              </div>
              <div>
                <dt className="text-muted">CMCHIS</dt>
                <dd className="num font-medium">{masked(m.cmchis_last4)}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>

      {hh.worker && (
        <section className="panel flex items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="text-[0.875rem] text-muted">Your health worker</p>
            <p className="font-semibold">
              {hh.worker.name}, {WORKER_KIND[hh.worker.kind] ?? hh.worker.kind}
            </p>
            {hh.subCentre && (
              <p className="flex flex-wrap items-center gap-2 text-[0.875rem] text-muted">
                {hh.subCentre.name} <BeingChecked status={hh.subCentre.status} />
              </p>
            )}
          </div>
          <span className="flex shrink-0 items-center gap-1.5 text-[0.875rem] text-muted">
            <Phone className="size-4" aria-hidden /> Number not added yet
          </span>
        </section>
      )}

      <Building what="Health QR for each person, printable card, and text-size and voice settings" />
      <ComingSoon module="abha" />
    </div>
  );
}
