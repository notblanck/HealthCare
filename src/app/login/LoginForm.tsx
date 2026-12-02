"use client";
import { useState, useTransition } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { signIn } from "@/app/actions/session";
import type { Role } from "@/lib/auth";

export type DemoAccount = { email: string; role: Role; label: string; hint: string | null; sort: number };

type Tab = "beneficiary" | "worker" | "other";
const TABS: { id: Tab; label: string; sub: string }[] = [
  { id: "beneficiary", label: "Family", sub: "Beneficiary" },
  { id: "worker", label: "Worker", sub: "VHN, ASHA, MTM" },
  { id: "other", label: "Other", sub: "Doctor, pharmacy" },
];
const OTHER_ROLES: Role[] = ["doctor", "pharmacy", "patient"];
const OTHER_LABEL: Partial<Record<Role, string>> = { doctor: "Doctor", pharmacy: "Pharmacy", patient: "Patient (Tiruppur demo)" };

const tabOf = (r: Role): Tab => (r === "beneficiary" ? "beneficiary" : r === "worker" ? "worker" : "other");

function initials(s: string) {
  const w = s.replace(/^Dr\.\s*/, "").replace(/\(.*\)|'s family/g, "").split(/[\s.]+/).filter(Boolean);
  return ((w[0]?.[0] ?? "") + (w[1]?.[0] ?? "")).toUpperCase();
}

export function LoginForm({ accounts, next }: { accounts: DemoAccount[]; next?: string | null }) {
  const [tab, setTab] = useState<Tab>("beneficiary");
  const [email, setEmail] = useState<string>(accounts.find((a) => a.role === "beneficiary")?.email ?? "");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const forTab = accounts
    .filter((a) => tabOf(a.role) === tab)
    .sort((a, b) => (tab === "other" ? OTHER_ROLES.indexOf(a.role) - OTHER_ROLES.indexOf(b.role) : 0) || a.sort - b.sort);

  function choose(t: Tab) {
    setTab(t);
    setEmail(accounts.find((a) => tabOf(a.role) === t)?.email ?? "");
    setError(null);
  }

  return (
    <form
      className="mt-8 space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await signIn({ email, pin, next });
          if (res && !res.ok) setError("That PIN doesn’t match. The demo PIN is 123456.");
        });
      }}
    >
      <div>
        <span className="label" id="role-label">
          I am
        </span>
        <div role="radiogroup" aria-labelledby="role-label" className="grid grid-cols-3 gap-1 rounded-2xl bg-sunken p-1 shadow-[inset_0_0_0_1px_var(--color-line)]">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={tab === t.id}
              onClick={() => choose(t.id)}
              className={`flex min-h-[60px] flex-col items-center justify-center rounded-xl px-1 text-center leading-tight transition-all ${
                tab === t.id ? "bg-surface text-ink shadow-[0_0_0_1px_var(--color-line),var(--shadow-sm)]" : "text-muted hover:text-ink"
              }`}
            >
              <span className="text-[0.9375rem] font-semibold">{t.label}</span>
              <span className="mt-0.5 text-[0.6875rem]">{t.sub}</span>
            </button>
          ))}
        </div>
      </div>

      <fieldset>
        <legend className="label">Demo user</legend>
        <div className="panel rows overflow-hidden">
          {forTab.length === 0 && <p className="px-4 py-5 text-[0.875rem] text-muted">No demo users yet. Run the seed.</p>}
          {forTab.map((a, i) => (
            <div key={a.email}>
              {tab === "other" && (i === 0 || forTab[i - 1].role !== a.role) && (
                <p className="bg-sunken px-4 py-1.5 text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-muted">{OTHER_LABEL[a.role]}</p>
              )}
              <label className="flex min-h-16 cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-sunken has-[:checked]:bg-sunken">
                <span className="num grid size-10 shrink-0 place-items-center rounded-full bg-ink/[0.06] text-[0.75rem] font-semibold text-ink-2" aria-hidden>
                  {initials(a.label)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{a.label}</span>
                  {a.hint && <span className="block text-[0.8125rem] text-muted">{a.hint}</span>}
                </span>
                <input type="radio" name="user" value={a.email} checked={email === a.email} onChange={() => setEmail(a.email)} className="size-5 accent-[#0c0c10]" />
              </label>
            </div>
          ))}
        </div>
      </fieldset>

      <div>
        <div className="flex items-baseline justify-between">
          <label htmlFor="pin" className="label">
            PIN
          </label>
          <button type="button" onClick={() => setPin("123456")} className="min-h-11 px-1 text-[0.875rem] font-medium text-accent hover:underline">
            Use demo PIN
          </button>
        </div>
        <input
          id="pin"
          inputMode="numeric"
          autoComplete="off"
          pattern="[0-9]*"
          maxLength={8}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          className="field num text-lg tracking-[0.4em]"
          placeholder="••••••"
          aria-invalid={!!error}
        />
        {error && (
          <p role="alert" className="mt-2 text-[0.875rem] font-medium text-neg">
            {error}
          </p>
        )}
      </div>

      <button type="submit" disabled={pending || !email || pin.length < 4} className="btn btn-primary btn-lg w-full">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        {pending ? "Signing in…" : "Sign in"}
        {!pending && <ArrowRight className="size-4" aria-hidden />}
      </button>
    </form>
  );
}
