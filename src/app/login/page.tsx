import Link from "next/link";
import { Check, Sunrise, Moon, CalendarClock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { LoginForm, type DemoAccount } from "./LoginForm";
import { Logo } from "@/components/Logo";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; erased?: string }> }) {
  const { next, erased } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase.from("demo_accounts").select("email, role, label, hint, sort").order("sort").order("email");

  return (
    <main className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <section className="flex flex-col bg-surface px-5 py-8 sm:px-10 lg:px-16">
        <Logo size={30} />
        <div className="mx-auto my-auto w-full max-w-[26rem] py-10">
          <h1 className="text-[2rem] font-semibold leading-tight tracking-[-0.03em]">Sign in to the demo</h1>
          <p className="mt-2 text-muted">Pick a role and a demo user. Every demo account uses PIN 123456.</p>
          {erased && (
            <p role="status" className="mt-4 rounded-xl bg-pos-soft px-4 py-3 font-medium text-pos">
              Your family&rsquo;s data and login were deleted ✓
            </p>
          )}
          {next && <p className="mt-4 rounded-xl bg-rx-soft px-4 py-3 text-[0.875rem] font-medium text-rx">Sign in to open the prescription you scanned.</p>}
          <LoginForm accounts={(data ?? []) as DemoAccount[]} next={next ?? null} />
          <p className="mt-8 border-t border-line pt-5 text-[0.875rem] leading-relaxed text-muted">
            In a real launch, families sign in with a mobile OTP or their ABHA number, and the PHC creates health-worker accounts. Scripd is not a government app.{" "}
            <Link href="/about" className="font-medium text-ink underline">
              What&rsquo;s real in this prototype
            </Link>
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3 text-[0.875rem]">
            <span className="badge badge-neutral h-8 px-3">District: Thiruvallur</span>
            <ComingSoon module="district_picker" compact />
          </div>
        </div>
      </section>

      <aside className="relative hidden overflow-hidden bg-ink text-white lg:flex lg:flex-col lg:justify-between lg:p-16" aria-label="How Scripd works">
        <div className="max-w-[32rem]">
          <h2 className="text-[2.5rem] font-semibold leading-[1.05] tracking-[-0.035em]">One phone. The whole family&rsquo;s health.</h2>
          <p className="mt-5 max-w-[28rem] text-[1.0625rem] leading-relaxed text-white/70">
            Scan a prescription and see every tablet in plain words. See checkups, vaccines and schemes for each person in the family. Your health
            worker updates visits by scanning your QR. Built for elders, pregnant women and young children in Thiruvallur.
          </p>
        </div>

        <div className="relative mx-auto mt-12 h-[25rem] w-full max-w-[34rem]" aria-hidden>
          <figure className="absolute left-0 top-4 w-[19.5rem] rotate-[-3deg] rounded-2xl bg-white p-5 text-ink shadow-[0_40px_80px_-24px_rgb(0_0_0/0.6)]">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-full bg-rx text-white">
                <Check className="size-5" strokeWidth={3} />
              </span>
              <div>
                <p className="text-sm font-semibold">Reminders set</p>
                <p className="text-xs text-muted">Murugan · 3 medicines</p>
              </div>
            </div>
            <ul className="mt-4 space-y-2.5 text-[0.8125rem]">
              {[
                { I: Sunrise, c: "bg-morning-soft text-morning", n: "Metformin 500 mg", w: "Morning, after food · for blood sugar" },
                { I: Sunrise, c: "bg-morning-soft text-morning", n: "Amlodipine 5 mg", w: "Morning · for BP" },
                { I: Moon, c: "bg-night-soft text-night", n: "Atorvastatin 10 mg", w: "Night · for cholesterol" },
              ].map(({ I, c, n, w }) => (
                <li key={n} className="flex items-center gap-3">
                  <span className={`grid size-8 place-items-center rounded-lg ${c}`}>
                    <I className="size-4" />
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
              <CalendarClock className="size-4 text-pregnant" /> Next checkup
            </div>
            <p className="mt-2 text-[1.5rem] font-semibold leading-tight tracking-[-0.03em]">ANC visit 3</p>
            <p className="mt-1 text-xs text-muted">Kavitha · 24 weeks pregnant</p>
            <p className="mt-3 rounded-lg bg-pregnant-soft px-3 py-2 text-[0.8125rem] font-semibold text-pregnant">Visit recorded by Selvi, VHN ✓</p>
          </figure>
        </div>

        <p className="mt-10 text-xs text-white/45">Illustration uses fictional demo data.</p>
      </aside>
    </main>
  );
}
