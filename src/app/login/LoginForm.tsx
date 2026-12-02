"use client";
import { useState, useTransition } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { signIn } from "@/app/actions/session";
import type { Role } from "@/lib/auth";

export type DemoAccount = { email: string; role: Role; label: string; hint: string | null; sort: number };

const ROLES: { r: Role; label: string }[] = [
  { r: "patient", label: "Patient" },
  { r: "doctor", label: "Doctor" },
  { r: "pharmacy", label: "Pharmacy" },
];

function initials(s: string) {
  const w = s.replace(/^Dr\.\s*/, "").replace(/\(.*\)/, "").split(/[\s.]+/).filter(Boolean);
  return ((w[0]?.[0] ?? "") + (w[1]?.[0] ?? "")).toUpperCase();
}

export function LoginForm({ accounts, next }: { accounts: DemoAccount[]; next?: string | null }) {
  const [role, setRole] = useState<Role>("patient");
  const [email, setEmail] = useState<string>(accounts.find((a) => a.role === "patient")?.email ?? "");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const forRole = accounts.filter((a) => a.role === role);

  function chooseRole(r: Role) {
    setRole(r);
    setEmail(accounts.find((a) => a.role === r)?.email ?? "");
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
          I am a
        </span>
        <div role="radiogroup" aria-labelledby="role-label" className="grid grid-cols-3 gap-1 rounded-xl bg-sunken p-1 shadow-[inset_0_0_0_1px_var(--color-line)]">
          {ROLES.map(({ r, label }) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={role === r}
              onClick={() => chooseRole(r)}
              className={`min-h-10 rounded-lg px-1 text-[0.875rem] font-medium transition-all ${
                role === r ? "bg-surface text-ink shadow-[0_0_0_1px_var(--color-line),var(--shadow-sm)]" : "text-muted hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <fieldset>
        <legend className="label">Demo user</legend>
        <div className="panel rows overflow-hidden">
          {forRole.length === 0 && <p className="px-4 py-5 text-[0.875rem] text-muted">No demo users yet. Run the seed.</p>}
          {forRole.map((a) => (
            <label key={a.email} className="flex min-h-16 cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-sunken has-[:checked]:bg-sunken">
              <span className="num grid size-9 shrink-0 place-items-center rounded-full bg-ink/[0.06] text-[0.75rem] font-semibold text-ink-2">{initials(a.label)}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{a.label}</span>
                {a.hint && <span className="block truncate text-[0.8125rem] text-muted">{a.hint}</span>}
              </span>
              <input type="radio" name="user" value={a.email} checked={email === a.email} onChange={() => setEmail(a.email)} className="size-4 accent-[#0c0c10]" />
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <div className="flex items-baseline justify-between">
          <label htmlFor="pin" className="label">
            PIN
          </label>
          <button type="button" onClick={() => setPin("123456")} className="text-[0.8125rem] font-medium text-accent hover:underline">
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
          <p role="alert" className="mt-2 text-[0.8125rem] font-medium text-neg">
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
