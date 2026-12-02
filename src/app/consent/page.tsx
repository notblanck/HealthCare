import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { loadHousehold } from "@/lib/household";
import { Logo } from "@/components/Logo";
import { SignOutButton } from "@/components/SignOutButton";
import { ConsentButtons } from "./ConsentButtons";

export const metadata = { title: "Your consent" };

/** First-use consent for the whole family (Digital Personal Data Protection Act, 2023; PRD guardrail 12). */
export default async function ConsentPage({ searchParams }: { searchParams: Promise<{ declined?: string }> }) {
  const profile = await requireRole("beneficiary");
  const { declined } = await searchParams;
  const hh = await loadHousehold(profile.household_id!);
  if (hh.members.length > 0 && hh.members.every((m) => m.consent_at)) redirect("/b");

  return (
    <main className="mx-auto w-full max-w-[30rem] flex-1 px-4 py-6">
      <div className="mb-6 flex items-center justify-between">
        <Logo size={28} />
        <SignOutButton label />
      </div>
      <span className="grid size-14 place-items-center rounded-2xl bg-rx-soft text-rx">
        <ShieldCheck className="size-7" aria-hidden />
      </span>
      <h1 className="mt-4 text-[1.75rem] font-semibold leading-tight tracking-[-0.03em]">Before you start</h1>
      <p className="mt-2 leading-relaxed text-ink-2">
        Scripd keeps health records for your family so you get reminders, and so your health worker can help you. We need your permission first.
      </p>

      {declined && (
        <p role="status" className="mt-4 rounded-xl bg-warn-soft px-4 py-3 leading-relaxed text-warn">
          Without your permission the app can&rsquo;t keep your family&rsquo;s records. You can come back and agree at any time.
        </p>
      )}

      <section className="panel mt-6 divide-y divide-line">
        <div className="p-4">
          <h2 className="font-semibold">Whose records</h2>
          <p className="mt-1 text-ink-2">{hh.members.map((m) => m.name).join(", ")}</p>
        </div>
        <div className="p-4">
          <h2 className="font-semibold">What we keep</h2>
          <p className="mt-1 leading-relaxed text-ink-2">
            Names, age, pregnancy or child details, prescriptions, medicines taken, checkups, and readings your health worker records (like BP, sugar or Hb).
          </p>
        </div>
        <div className="p-4">
          <h2 className="font-semibold">Who can see it</h2>
          <p className="mt-1 leading-relaxed text-ink-2">
            Your family on this phone, and the health worker assigned to your area{hh.worker ? ` (${hh.worker.name})` : ""}. Nobody else. We never ask for your Aadhaar
            number.
          </p>
        </div>
        <div className="p-4">
          <h2 className="font-semibold">Your choices</h2>
          <p className="mt-1 leading-relaxed text-ink-2">
            You can stop at any time, and ask for your family&rsquo;s data to be deleted from the Family tab. We record the date and time you agree.
          </p>
        </div>
      </section>
      <p className="mt-3 text-[0.875rem] text-muted">This follows India&rsquo;s Digital Personal Data Protection Act, 2023. Demo: no real data is collected.</p>

      <div className="mt-6">
        <ConsentButtons />
      </div>
    </main>
  );
}
