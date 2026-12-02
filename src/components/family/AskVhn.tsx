"use client";
import { useState, useTransition } from "react";
import { Check, Loader2, MessageCircleQuestion } from "lucide-react";
import { askVhn } from "@/app/actions/family";

/** Sends a question to the family's health worker as a task on her list. */
export function AskVhn({ memberId, topic, text, label = "Ask my VHN", vhn }: { memberId: string; topic: "scheme" | "checkup"; text: string; label?: string; vhn?: string | null }) {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  if (sent)
    return (
      <p role="status" className="flex min-h-14 items-center gap-2 font-medium text-pos">
        <Check className="size-5" aria-hidden /> Sent to {vhn ?? "your health worker"} ✓
      </p>
    );
  return (
    <div>
      <button
        type="button"
        className="btn btn-secondary w-full"
        disabled={busy}
        onClick={() =>
          start(async () => {
            const r = await askVhn(memberId, topic, text);
            if (r.ok) setSent(true);
            else setError(r.error);
          })
        }
      >
        {busy ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <MessageCircleQuestion className="size-5" aria-hidden />} {label}
      </button>
      {error && <p className="mt-1 text-neg">{error}</p>}
    </div>
  );
}
