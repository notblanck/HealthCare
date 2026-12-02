import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { loadPatient } from "@/lib/patient-data";
import { course, courseEnd } from "@/lib/schedule";
import { dateShort, plural } from "@/lib/format";
import { MedicineCard } from "@/components/rx/MedicineCard";

export const metadata = { title: "Medicines" };

export default async function MedsPage() {
  const profile = await requireRole("patient");
  const { today, prescriptions } = await loadPatient(profile.patient_id!, 0);
  const received = prescriptions.filter((r) => r.received_at);
  const all = received.flatMap((r) => r.prescription_items.map((i) => ({ i, r })));
  const current = all.filter(({ i }) => course(i, today).state !== "done");
  const past = received.filter((r) => {
    const end = courseEnd(r.prescription_items);
    return end !== null && end < today;
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-[1.5rem] font-semibold tracking-[-0.03em]">Medicines</h1>
        <p className="mt-1 text-[0.9375rem] text-muted">{current.length ? `${plural(current.length, "medicine")} you are taking now.` : "Nothing to take right now."}</p>
      </header>

      <section className="space-y-3">
        {current.map(({ i, r }) => (
          <div key={i.id}>
            <MedicineCard item={i} today={today} />
            <Link href={`/rx/${r.code}`} className="mt-1.5 inline-flex items-center gap-1 px-1 text-[0.75rem] font-medium text-muted hover:text-ink">
              From {r.doctor_name}, {dateShort(r.issued_on)} <ArrowRight className="size-3" aria-hidden />
            </Link>
          </div>
        ))}
      </section>

      {past.length > 0 && (
        <section>
          <h2 className="mb-3 text-[1.0625rem] font-semibold">Past prescriptions</h2>
          <ul className="panel rows overflow-hidden">
            {past.map((r) => (
              <li key={r.id}>
                <Link href={`/rx/${r.code}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-sunken">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{r.diagnosis ?? "Prescription"}</p>
                    <p className="text-[0.8125rem] text-muted">
                      {r.doctor_name} · {dateShort(r.issued_on)} · {r.prescription_items.map((i) => i.name).join(", ")}
                    </p>
                  </div>
                  <ArrowRight className="size-4 shrink-0 text-faint" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
