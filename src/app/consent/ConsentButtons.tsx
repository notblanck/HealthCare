"use client";
import { useState, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import { answerConsent } from "@/app/actions/consent";

export function ConsentButtons() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const go = (agreed: boolean) =>
    start(async () => {
      const r = await answerConsent(agreed);
      if (r && !r.ok) setError(r.error);
    });
  return (
    <div className="space-y-3">
      {error && (
        <p role="alert" className="rounded-xl bg-neg-soft px-4 py-3 font-medium text-neg">
          {error}
        </p>
      )}
      <button type="button" className="btn btn-primary btn-lg w-full" disabled={pending} onClick={() => go(true)}>
        {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <Check className="size-5" aria-hidden />} I agree
      </button>
      <button type="button" className="btn btn-secondary w-full" disabled={pending} onClick={() => go(false)}>
        Not now
      </button>
    </div>
  );
}
