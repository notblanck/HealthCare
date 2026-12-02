import { HeartPulse, Phone, ShieldCheck } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { loadPatient } from "@/lib/patient-data";
import { course } from "@/lib/schedule";
import { SEX } from "@/lib/rx-types";
import { HomeDigipin } from "./HomeDigipin";

export const metadata = { title: "Health card" };

export default async function CardPage() {
  const profile = await requireRole("patient");
  const { today, patient, prescriptions } = await loadPatient(profile.patient_id!, 0);
  const age = Number(today.slice(0, 4)) - patient.birth_year;
  const current = prescriptions
    .filter((r) => r.received_at)
    .flatMap((r) => r.prescription_items)
    .filter((i) => course(i, today).state === "active");

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-[1.5rem] font-semibold tracking-[-0.03em]">Health card</h1>
        <p className="mt-1 text-[0.9375rem] text-muted">What a doctor, pharmacist or ambulance crew needs to know, in one place.</p>
      </header>

      <section className="overflow-hidden rounded-[1.25rem] bg-ink p-5 text-white shadow-[var(--shadow-lg)]">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[0.75rem] font-medium uppercase tracking-[0.1em] text-white/50">Patient</p>
            <p className="mt-1 text-[1.375rem] font-semibold tracking-[-0.02em]">{patient.name}</p>
            <p className="text-[0.875rem] text-white/65">
              {age} years · {SEX[patient.sex]}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[0.75rem] font-medium uppercase tracking-[0.1em] text-white/50">Blood</p>
            <p className="mt-1 text-[1.75rem] font-semibold leading-none">{patient.blood_group ?? "—"}</p>
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-white/10 pt-4 text-[0.875rem]">
          <div>
            <dt className="text-white/50">Allergies</dt>
            <dd className={`mt-0.5 font-semibold ${patient.allergies.length ? "text-[#fca5a5]" : ""}`}>{patient.allergies.length ? patient.allergies.join(", ") : "None known"}</dd>
          </div>
          <div>
            <dt className="text-white/50">Conditions</dt>
            <dd className="mt-0.5 font-medium">{patient.conditions.length ? patient.conditions.join(", ") : "None recorded"}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-white/50">Taking now</dt>
            <dd className="mt-0.5 font-medium">{current.length ? current.map((i) => `${i.name} ${i.strength ?? ""}`.trim()).join(", ") : "No medicines"}</dd>
          </div>
        </dl>
      </section>

      <section className="panel p-4">
        <h2 className="font-semibold">Home DIGIPIN</h2>
        <p className="mb-3 mt-0.5 text-[0.8125rem] leading-relaxed text-muted">
          India Post&rsquo;s 10-character code for the 4 m × 4 m square at your gate. Pharmacies deliver to it, and an ambulance can find you with it.
        </p>
        <HomeDigipin current={patient.home_digipin} address={patient.home_address} />
        {patient.home_address && <p className="mt-3 border-t border-line pt-3 text-[0.8125rem] text-muted">{patient.home_address}</p>}
      </section>

      {patient.emergency_name && (
        <section className="panel flex items-center gap-3 p-4">
          <span className="grid size-10 place-items-center rounded-xl bg-neg-soft text-neg">
            <HeartPulse className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[0.8125rem] text-muted">Emergency contact</p>
            <p className="font-medium">{patient.emergency_name}</p>
          </div>
          <a href={`tel:${patient.emergency_phone?.replace(/\s/g, "")}`} className="btn btn-secondary btn-sm">
            <Phone className="size-4" aria-hidden /> Call
          </a>
        </section>
      )}

      <p className="flex gap-2 px-1 text-[0.75rem] leading-relaxed text-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        Only you, clinics that have treated you, and a pharmacy filling your order can see this. In production it would link to your ABHA health ID with your consent.
      </p>
    </div>
  );
}
