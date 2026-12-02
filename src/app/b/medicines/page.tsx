import { requireRole } from "@/lib/auth";
import { loadHousehold } from "@/lib/household";
import { conditionText, isCurrent, lineView, loadFamilyMeds } from "@/lib/family-meds";
import { dateLong } from "@/lib/format";
import { MemberChips } from "@/components/family/MemberChips";
import { AddPrescription, FlagButton } from "@/components/family/AddPrescription";
import { DecodedLine } from "@/components/rx/DecodedLine";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata = { title: "Medicines" };

export default async function Medicines({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const profile = await requireRole("beneficiary");
  const { m } = await searchParams;
  const hh = await loadHousehold(profile.household_id!);
  const me = hh.members.find((x) => x.name === profile.display_name) ?? hh.members[0];
  const member = hh.members.find((x) => x.id === m) ?? me;
  const data = await loadFamilyMeds([member.id], hh.today);
  const current = data.rx.filter((r) => isCurrent(r, hh.today));
  const past = data.rx.filter((r) => !isCurrent(r, hh.today));

  return (
    <div className="space-y-6">
      <h1 className="text-[1.5rem] font-semibold tracking-[-0.03em]">Medicines</h1>
      <MemberChips members={hh.members} selected={member.id} base="/b/medicines" />

      <AddPrescription key={member.id} memberId={member.id} memberName={member.name} />

      <section aria-labelledby="current-h" className="space-y-4">
        <h2 id="current-h" className="text-[1.25rem] font-semibold">
          {member.name}&rsquo;s medicines now
        </h2>
        {current.length === 0 && <p className="panel p-4 text-ink-2">No current prescriptions. Add one above.</p>}
        {current.map((r) => {
          const c = conditionText(data.conditions, r.id);
          return (
            <article key={r.id} className="space-y-3">
              <p className="text-[0.875rem] text-muted">
                Added {dateLong(r.issued_on)} · {r.source === "photo" ? "from a photo" : r.source === "typed" ? "typed in" : "from the doctor"}
              </p>
              {c.written.length > 0 && (
                <p className="panel p-4">
                  <span className="font-semibold">Doctor&rsquo;s note:</span> {c.written.join(", ")}
                </p>
              )}
              {c.forText.length > 0 && (
                <p className="panel p-4">
                  <span className="font-semibold">Your medicines are for:</span> {c.forText.join(", ")}
                </p>
              )}
              <ul className="space-y-3">
                {r.prescription_items.map((i) => (
                  <li key={i.id}>
                    <DecodedLine l={lineView(i, hh.today)} />
                  </li>
                ))}
              </ul>
              {r.raw_text && (
                <details className="panel p-4">
                  <summary className="min-h-11 cursor-pointer font-semibold">What was written</summary>
                  <pre className="mt-2 whitespace-pre-wrap font-mono text-[0.9375rem]">{r.raw_text}</pre>
                </details>
              )}
              <div className="grid gap-2">
                {r.prescription_items.some((i) => !i.needs_review) && (
                  <a href={`/b/medicines/${r.id}/ics`} className="btn btn-secondary">
                    Add reminders to phone calendar
                  </a>
                )}
                <FlagButton rxId={r.id} />
              </div>
            </article>
          );
        })}
      </section>

      {past.length > 0 && (
        <details className="panel p-4">
          <summary className="min-h-11 cursor-pointer font-semibold">Past prescriptions ({past.length})</summary>
          <ul className="mt-2 space-y-2 text-ink-2">
            {past.map((r) => (
              <li key={r.id}>
                {dateLong(r.issued_on)}: {r.prescription_items.map((i) => (i.needs_review ? i.raw_line : i.name)).join(", ")}
              </li>
            ))}
          </ul>
        </details>
      )}

      <div className="space-y-2">
        <ComingSoon module="doctor_erx" />
        <ComingSoon module="payments" />
      </div>
    </div>
  );
}
