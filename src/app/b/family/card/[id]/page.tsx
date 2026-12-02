import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ChevronLeft } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { loadHousehold } from "@/lib/household";
import { masked } from "@/lib/members";
import { memberQrSvg } from "@/lib/member-qr";
import { Logo } from "@/components/Logo";
import { PersonaBadge } from "@/components/Persona";
import { PrintButton } from "@/components/PrintButton";

export const metadata = { title: "Health card" };

/** Printable wallet card with the member's QR (browser "Save as PDF" makes the PDF). */
export default async function Card({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const profile = await requireRole("beneficiary");
  const hh = await loadHousehold(profile.household_id!);
  const m = hh.members.find((x) => x.id === id && !x.name.startsWith("Test-"));
  if (!m) notFound();
  const qr = await memberQrSvg(m.qr_token);
  return (
    <div className="space-y-4">
      <Link href="/b/family" className="no-print btn btn-ghost -ml-2.5 px-2">
        <ChevronLeft className="size-5" aria-hidden /> Back
      </Link>
      <article className="mx-auto w-full max-w-[24rem] overflow-hidden rounded-2xl bg-white shadow-[0_0_0_1px_var(--color-line),var(--shadow-md)] print:shadow-[0_0_0_1px_#999]">
        <header className="flex items-center justify-between bg-ink px-4 py-3 text-white">
          <Logo size={22} tone="light" />
          <span className="text-[0.8125rem]">Family health card</span>
        </header>
        <div className="flex gap-4 p-4">
          <div className="size-36 shrink-0" dangerouslySetInnerHTML={{ __html: qr }} />
          <div className="min-w-0">
            <p className="text-[1.25rem] font-semibold">{m.name}</p>
            <div className="mt-1">
              <PersonaBadge persona={m.persona} />
            </div>
            <dl className="mt-2 space-y-0.5 text-[0.8125rem]">
              <div>
                <dt className="inline text-muted">ABHA </dt>
                <dd className="num inline">{masked(m.abha_last4)}</dd>
              </div>
              <div>
                <dt className="inline text-muted">RCH </dt>
                <dd className="num inline">{masked(m.rch_last4)}</dd>
              </div>
            </dl>
            {hh.worker && <p className="mt-2 text-[0.8125rem] text-muted">Health worker: {hh.worker.name}</p>}
          </div>
        </div>
        <p className="border-t border-line px-4 py-2 text-[0.75rem] text-muted">Show this to your health worker. The code holds no personal details. Demo card, not a government ID.</p>
      </article>
      <div className="no-print mx-auto max-w-[24rem]">
        <PrintButton />
      </div>
    </div>
  );
}
