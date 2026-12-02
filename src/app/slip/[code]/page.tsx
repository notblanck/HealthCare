import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { ChevronLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { formatRxCode, normaliseRxCode, rxUrl } from "@/lib/rx";
import { normRxView, SEX, type RxView } from "@/lib/rx-types";
import { FOOD_LABEL, pattern } from "@/lib/schedule";
import { dateDay, dateLong } from "@/lib/format";
import { Logo } from "@/components/Logo";
import { Digipin } from "@/components/Digipin";
import { SlipActions } from "./SlipActions";

export const metadata = { title: "Prescription slip" };

/** The paper the patient walks out with. The QR opens the same prescription on any phone. */
export default async function SlipPage({ params }: { params: Promise<{ code: string }> }) {
  const code = normaliseRxCode((await params).code);
  if (!code) notFound();
  const profile = await getProfile();
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_rx", { p_code: code });
  if (!data || (data as { denied?: boolean }).denied || !(data as RxView).rx.verified) notFound();
  const v = normRxView(data as RxView);
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const qr = await QRCode.toString(rxUrl(origin, code), { type: "svg", margin: 0, errorCorrectionLevel: "M" });
  const { rx, patient, clinic, items } = v;

  return (
    <main className="mx-auto w-full max-w-[42rem] flex-1 px-4 py-6 print:max-w-none print:p-0">
      <div className="no-print mb-4 flex items-center justify-between">
        <Link href={profile?.role === "doctor" ? "/doctor" : `/rx/${code}`} className="btn btn-ghost -ml-2.5 px-2">
          <ChevronLeft className="size-5" aria-hidden /> Back
        </Link>
        <SlipActions />
      </div>

      <article className="panel overflow-hidden bg-white print:shadow-none">
        <header className="flex items-start justify-between gap-4 border-b-2 border-ink px-7 py-6">
          <div>
            <p className="text-[1.25rem] font-semibold tracking-[-0.02em]">{rx.doctor_name}</p>
            <p className="text-[0.8125rem] text-ink-2">{rx.doctor_meta}</p>
            {clinic && (
              <div className="mt-2 text-[0.8125rem] text-muted">
                <p className="font-medium text-ink-2">{clinic.name}</p>
                <p>{clinic.address}</p>
                <p>
                  {clinic.phone} · {clinic.hours}
                </p>
                <p className="mt-1 flex items-center gap-1.5">
                  DIGIPIN <Digipin code={clinic.digipin} size="sm" label={false} />
                </p>
              </div>
            )}
          </div>
          <div className="text-center">
            <div className="size-[7.5rem]" dangerouslySetInnerHTML={{ __html: qr }} />
            <p className="mt-1.5 font-mono text-[0.9375rem] font-semibold tracking-[0.12em]">{formatRxCode(code)}</p>
            <p className="text-[0.625rem] text-muted">Scan with Scripd</p>
          </div>
        </header>

        <section className="flex flex-wrap justify-between gap-x-6 gap-y-1 border-b border-line px-7 py-3 text-[0.875rem]">
          <p>
            <span className="text-muted">Patient </span>
            <span className="font-semibold">{patient.name}</span> · {patient.age} y · {SEX[patient.sex]}
          </p>
          <p>
            <span className="text-muted">Date </span>
            {dateLong(rx.issued_on)}
          </p>
          {patient.allergies.length > 0 && (
            <p className="basis-full font-semibold text-neg">Allergies: {patient.allergies.join(", ")}</p>
          )}
        </section>

        <section className="px-7 py-5">
          {rx.diagnosis && (
            <p className="text-[0.875rem]">
              <span className="text-muted">Diagnosis: </span>
              <span className="font-medium">{rx.diagnosis}</span>
            </p>
          )}
          <p className="mt-4 font-serif text-[1.75rem] font-semibold italic leading-none">℞</p>
          <ol className="mt-3 space-y-3">
            {items.map((i, n) => (
              <li key={i.id} className="grid grid-cols-[1.5rem_1fr_auto] gap-x-3 text-[0.9375rem]">
                <span className="num text-muted">{n + 1}.</span>
                <div>
                  <p className="font-semibold">
                    {i.name} {i.strength} <span className="font-normal capitalize text-muted">({i.form})</span>
                  </p>
                  <p className="text-[0.8125rem] text-ink-2">
                    {i.dose} · {FOOD_LABEL[i.food].toLowerCase()}
                    {i.sos ? " · when needed" : ""}
                    {i.instructions ? ` · ${i.instructions}` : ""}
                  </p>
                </div>
                <p className="text-right">
                  <span className="font-mono font-semibold">{i.morning + i.afternoon + i.night > 0 ? pattern(i) : "SOS"}</span>
                  <span className="block text-[0.75rem] text-muted">{i.days ? `${i.days} days` : "continue"}</span>
                </p>
              </li>
            ))}
          </ol>
        </section>

        {(rx.advice || rx.tests.length > 0 || rx.follow_up_on) && (
          <section className="space-y-2 border-t border-line px-7 py-4 text-[0.875rem]">
            {rx.advice && (
              <p>
                <span className="font-semibold">Advice: </span>
                {rx.advice}
              </p>
            )}
            {rx.tests.length > 0 && (
              <p>
                <span className="font-semibold">Tests: </span>
                {rx.tests.join(", ")}
              </p>
            )}
            {rx.follow_up_on && (
              <p>
                <span className="font-semibold">Review on: </span>
                {dateDay(rx.follow_up_on)}
                {rx.follow_up_note ? ` · ${rx.follow_up_note}` : ""}
              </p>
            )}
          </section>
        )}

        <footer className="flex items-center justify-between gap-4 bg-sunken px-7 py-3 text-[0.6875rem] text-muted">
          <span>Issued digitally on Scripd and cannot be altered. Scan the QR to see the schedule and reminders.</span>
          <Logo size={18} />
        </footer>
      </article>
    </main>
  );
}
