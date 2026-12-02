"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { setOrderStatus } from "@/app/actions/pharmacy";

type Next = "packed" | "out_for_delivery" | "delivered" | "picked_up" | "cancelled";

const NEXT: Record<string, { delivery?: [Next, string]; pickup?: [Next, string] }> = {
  placed: { delivery: ["packed", "Mark packed"], pickup: ["packed", "Mark ready"] },
  packed: { delivery: ["out_for_delivery", "Send out"], pickup: ["picked_up", "Handed over"] },
  out_for_delivery: { delivery: ["delivered", "Mark delivered"] },
};

/** The pharmacy moves an order along: packed → out for delivery → delivered (or ready → picked up). */
export function OrderActions({ id, status, mode, compact = false }: { id: string; status: string; mode: "delivery" | "pickup"; compact?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const next = NEXT[status]?.[mode];
  if (!next) return null;
  const go = (s: Next) =>
    start(async () => {
      setError(null);
      const r = await setOrderStatus(id, s);
      if (r.ok) router.refresh();
      else setError(r.error);
    });
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        {!compact && (status === "placed" || status === "packed") && (
          <button type="button" className="btn btn-neg btn-sm" disabled={pending} onClick={() => go("cancelled")}>
            Cancel
          </button>
        )}
        <button type="button" className="btn btn-primary btn-sm" disabled={pending} onClick={() => go(next[0])}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {next[1]}
        </button>
      </div>
      {error && <p className="text-[0.75rem] text-neg">{error}</p>}
    </div>
  );
}
