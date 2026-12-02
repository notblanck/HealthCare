import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Logo } from "@/components/Logo";

export const metadata = { title: "What’s real" };

const ROWS: [string, string, string][] = [
  ["Prescriptions, schedules, dose tracking, orders, dispensing", "Real: hosted Postgres with Row Level Security; every write is a role-checked database function", "—"],
  ["Tamper-proof prescriptions", "Real: issued prescriptions, their lines and dispensing records cannot be edited or deleted (database triggers)", "Digital signature by the doctor (e.g. eSign / DSC)"],
  ["Slip QR", "Real: the QR is the prescription's URL; any phone camera opens it, and the app's scanner reads it", "—"],
  ["DIGIPIN", "Real: India Post's official algorithm, in TypeScript and in Postgres, tested against India Post's examples", "Address verification with the India Post DIGIPIN API"],
  ["Reading paper prescriptions", "Real: a vision model (Google Gemini Flash, or Claude via Vercel AI Gateway) only transcribes the text as written; the drug, timing and condition come from reviewed dictionaries, never from the AI; unclear lines say \"Ask your pharmacist\"; saved as \"not verified\"", "Pharmacist verification of the original slip"],
  ["Calendar reminders", "Real: a standard .ics file with a daily alarm for each dose and the follow-up", "Push / SMS / WhatsApp reminders"],
  ["Allergy check", "Real but basic: name and common cross-reactive groups (penicillins, NSAIDs, sulfa, cephalosporins)", "A licensed drug-interaction and allergy database"],
  ["Sign-in", "Demo accounts with a shared PIN", "Phone OTP or ABHA for patients; NMC / state council registry for doctors; drug-licence check for pharmacies"],
  ["Health records", "Stored only in this prototype", "ABDM: ABHA ID, consent manager, health information exchange"],
  ["Payments", "Not processed", "UPI collect / intent at the pharmacy"],
  ["People, clinics, pharmacies", "Fictional demo data in Tiruppur", "—"],
];

export default function About() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
      <div className="mb-6 flex items-center justify-between">
        <Link href="/" className="btn btn-ghost -ml-2.5 px-2">
          <ChevronLeft className="size-5" aria-hidden /> Back
        </Link>
        <Logo size={26} />
      </div>
      <h1 className="text-[2rem] font-semibold tracking-[-0.03em]">What&rsquo;s real in this prototype</h1>
      <p className="mt-2 max-w-2xl text-[1.0625rem] leading-relaxed text-muted">
        Scripd does for a prescription what UPI did for a payment: one scan, and everything that follows settles. The doctor issues it once; the patient&rsquo;s schedule, reminders,
        next visit, the pharmacy&rsquo;s order and the dispensing record all come from that one record.
      </p>
      <div className="panel mt-8 overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th>Area</th>
              <th>In this prototype</th>
              <th>For production</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([a, b, c]) => (
              <tr key={a}>
                <td className="font-medium">{a}</td>
                <td className="text-ink-2">{b}</td>
                <td className="text-muted">{c}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-6 text-[0.875rem] leading-relaxed text-muted">
        Scripd explains a prescription; it does not give medical advice. Medicine purposes are short, plain-language summaries. Always follow your doctor&rsquo;s and pharmacist&rsquo;s
        instructions.
      </p>
    </main>
  );
}
