import Link from "next/link";
import { Check, Sunrise, Sun, Moon, CalendarClock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { LoginForm, type DemoAccount } from "./LoginForm";
import { Logo } from "@/components/Logo";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("demo_accounts").select("email, role, label, hint, sort").order("sort").order("email");

  return (
    <main className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <section className="flex flex-col bg-surface px-5 py-8 sm:px-10 lg:px-16">
        <Logo size={30} />
        <div className="mx-auto my-auto w-full max-w-[26rem] py-10">
          <h1 className="text-[2rem] font-semibold leading-tight tracking-[-0.03em]">Sign in to the demo</h1>
          <p className="mt-2 text-muted">Pick a role and a demo user. Every demo account uses PIN 123456.</p>
          {next && <p className="mt-4 rounded-xl bg-rx-soft px-4 py-3 text-[0.875rem] font-medium text-rx">Sign in to open the prescription you scanned.</p>}
          <LoginForm accounts={(data ?? []) as DemoAccount[]} next={next ?? null} />
          <p className="mt-8 border-t border-line pt-5 text-[0.8125rem] leading-relaxed text-muted">
            In production, patients sign in with a phone OTP (or their ABHA health ID), and doctors and pharmacies with their registration.{" "}
            <Link href="/about" className="font-medium text-ink underline">
              What&rsquo;s real in this prototype
            </Link>
          </p>
        </div>
      </section>

      <aside className="relative hidden overflow-hidden bg-ink text-white lg:flex lg:flex-col lg:justify-between lg:p-16" aria-label="How Scripd works">
        <div className="max-w-[32rem]">
          <h2 className="text-[2.75rem] font-semibold leading-[1.05] tracking-[-0.035em]">Scan the prescription. Know exactly what to take, and when.</h2>
          <p className="mt-5 max-w-[28rem] text-[1.0625rem] leading-relaxed text-white/65">
            The doctor&rsquo;s slip carries a QR. One scan puts every medicine on the patient&rsquo;s phone: the dose, the time of day, before or after food,
            the last day, and the next visit, with the clinic&rsquo;s DIGIPIN.
          </p>
        </div>

        <div className="relative mx-auto mt-12 h-[25rem] w-full max-w-[34rem]">
          <figure className="absolute left-0 top-4 w-[19.5rem] rotate-[-3deg] rounded-2xl bg-white p-5 text-ink shadow-[0_40px_80px_-24px_rgb(0_0_0/0.6)]">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-full bg-rx text-white">
                <Check className="size-5" strokeWidth={3} aria-hidden />
              </span>
              <div>
                <p className="text-sm font-semibold">Prescription added</p>
                <p className="text-xs text-muted">Dr. A. Meenakshi · 5 medicines</p>
              </div>
            </div>
            <ul className="mt-4 space-y-2.5 text-[0.8125rem]">
              {[
                { I: Sunrise, c: "bg-morning-soft text-morning", n: "Azithromycin 500 mg", w: "Before breakfast · 3 days" },
                { I: Sun, c: "bg-afternoon-soft text-afternoon", n: "Paracetamol 650 mg", w: "After lunch · till Fri" },
                { I: Moon, c: "bg-night-soft text-night", n: "Cetirizine 10 mg", w: "After dinner · 5 days" },
              ].map(({ I, c, n, w }) => (
                <li key={n} className="flex items-center gap-3">
                  <span className={`grid size-8 place-items-center rounded-lg ${c}`}>
                    <I className="size-4" aria-hidden />
                  </span>
                  <span>
                    <span className="block font-medium">{n}</span>
                    <span className="block text-xs text-muted">{w}</span>
                  </span>
                </li>
              ))}
            </ul>
          </figure>
          <figure className="absolute bottom-0 right-0 w-[15.5rem] rotate-[2.5deg] rounded-2xl bg-white p-4 text-ink shadow-[0_40px_80px_-24px_rgb(0_0_0/0.6)]">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <CalendarClock className="size-4 text-rx" aria-hidden /> Next visit
            </div>
            <p className="mt-2 text-[1.75rem] font-semibold leading-none tracking-[-0.03em]">Mon, 7 Dec</p>
            <p className="mt-1 text-xs text-muted">Kongu Family Clinic</p>
            <p className="mt-3 rounded-lg bg-sunken px-3 py-2 font-mono text-[0.9375rem] font-semibold tracking-[0.04em]">M9F-5M8-KJPT</p>
            <p className="mt-1 text-[0.6875rem] text-muted">Clinic DIGIPIN · tap for directions</p>
          </figure>
        </div>

        <p className="mt-10 text-xs text-white/45">Illustration uses demo data from the Tiruppur prototype.</p>
      </aside>
    </main>
  );
}
