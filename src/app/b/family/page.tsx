import Link from "next/link";
import { cookies } from "next/headers";
import { Phone, Printer, QrCode } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { loadHousehold, WORKER_KIND } from "@/lib/household";
import { ageText, masked, pregnancyWeeks } from "@/lib/members";
import { visibleMembers } from "@/lib/family-facts";
import { memberQrSvg } from "@/lib/member-qr";
import { PersonaBadge } from "@/components/Persona";
import { ComingSoon } from "@/components/ComingSoon";
import { BeingChecked } from "@/components/DataStatus";
import { DisplaySettings } from "@/components/family/DisplaySettings";
import { DeleteData } from "@/components/family/DeleteData";
import type { TextSize, VoiceRate } from "@/lib/display";

export const metadata = { title: "Family" };

export default async function Family() {
  const profile = await requireRole("beneficiary");
  const hh = await loadHousehold(profile.household_id!);
  const family = visibleMembers(hh.members);
  const qrs = await Promise.all(family.map((m) => memberQrSvg(m.qr_token)));
  const jar = await cookies();
  const textSize = (jar.get("scripd_text")?.value ?? "normal") as TextSize;
  const voiceRate = (jar.get("scripd_voice")?.value ?? "normal") as VoiceRate;

  return (
    <div className="space-y-5">
      <h1 className="text-[1.5rem] font-semibold tracking-[-0.03em]">Family</h1>

      <ul className="space-y-3">
        {family.map((m, i) => (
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
            <details className="mt-3">
              <summary className="btn btn-secondary w-full list-none">
                <QrCode className="size-5" aria-hidden /> Show {m.name}&rsquo;s health QR
              </summary>
              <div className="mt-3 text-center">
                <div className="mx-auto w-full max-w-[16rem] rounded-xl bg-white p-2 shadow-[inset_0_0_0_1px_var(--color-line)]" role="img" aria-label={`Health QR for ${m.name}`} dangerouslySetInnerHTML={{ __html: qrs[i] }} />
                <p className="mt-2 text-[0.9375rem] text-ink-2">Show this to your health worker. It holds only a private code: no name, phone number or health details.</p>
                <Link href={`/b/family/card/${m.id}`} className="btn btn-ghost mt-1">
                  <Printer className="size-5" aria-hidden /> Printable card
                </Link>
              </div>
            </details>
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

      <ComingSoon module="abha" />
      <DisplaySettings textSize={textSize} voiceRate={voiceRate} />

      <section className="panel space-y-3 p-4" aria-labelledby="privacy-h">
        <h2 id="privacy-h" className="text-[1.125rem] font-semibold">
          Your data
        </h2>
        <p className="text-ink-2">Only your family on this phone and {hh.worker?.name ?? "your health worker"} can see these records. We never store Aadhaar numbers; other IDs are shown as the last 4 digits.</p>
        <DeleteData names={family.map((m) => m.name)} />
      </section>
    </div>
  );
}
