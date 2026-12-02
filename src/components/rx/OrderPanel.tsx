"use client";
import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Loader2, MapPin, Store, Truck } from "lucide-react";
import { placeOrder } from "@/app/actions/patient";
import { Digipin } from "@/components/Digipin";
import { haversineKm } from "@/lib/geo";
import { dateTime, km } from "@/lib/format";
import type { RxOrder } from "@/lib/rx-types";

export type PharmacyOpt = { id: string; name: string; address: string; hours: string | null; digipin: string; lat: number; lng: number; delivery_radius_km: number };

const STEPS: Record<"delivery" | "pickup", { key: string; label: string }[]> = {
  delivery: [
    { key: "placed", label: "Placed" },
    { key: "packed", label: "Packed" },
    { key: "out_for_delivery", label: "On the way" },
    { key: "delivered", label: "Delivered" },
  ],
  pickup: [
    { key: "placed", label: "Placed" },
    { key: "packed", label: "Ready" },
    { key: "picked_up", label: "Picked up" },
  ],
};

function OrderTrack({ o }: { o: RxOrder }) {
  const steps = STEPS[o.mode];
  const at = o.status === "cancelled" ? -1 : steps.findIndex((s) => s.key === o.status);
  return (
    <div className="panel p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="font-semibold">{o.pharmacy}</p>
          <p className="text-[0.8125rem] text-muted">
            {o.mode === "delivery" ? "Home delivery" : "Pickup at the counter"} · {o.code} · {dateTime(o.placed_at)}
          </p>
        </div>
        {o.mode === "delivery" ? <Truck className="size-5 text-muted" aria-hidden /> : <Store className="size-5 text-muted" aria-hidden />}
      </div>
      {o.status === "cancelled" ? (
        <p className="mt-3 text-[0.875rem] font-medium text-neg">Cancelled by the pharmacy</p>
      ) : (
        <ol className="mt-4 flex items-start">
          {steps.map((s, i) => (
            <li key={s.key} className="flex flex-1 flex-col items-center gap-1.5 text-center">
              <div className="flex w-full items-center">
                <span className={`h-0.5 flex-1 ${i === 0 ? "opacity-0" : i <= at ? "bg-pos" : "bg-line-strong"}`} />
                <span className={`grid size-6 place-items-center rounded-full ${i <= at ? "bg-pos text-white" : "bg-ink/[0.07] text-faint"}`}>
                  <Check className="size-3.5" strokeWidth={3} aria-hidden />
                </span>
                <span className={`h-0.5 flex-1 ${i === steps.length - 1 ? "opacity-0" : i < at ? "bg-pos" : "bg-line-strong"}`} />
              </div>
              <span className={`text-[0.6875rem] font-medium ${i <= at ? "text-ink" : "text-muted"}`}>{s.label}</span>
            </li>
          ))}
        </ol>
      )}
      {o.mode === "delivery" && o.deliver_digipin && (
        <p className="mt-3 flex items-center gap-2 border-t border-line pt-3 text-[0.8125rem] text-muted">
          Delivering to <Digipin code={o.deliver_digipin} size="sm" />
        </p>
      )}
    </div>
  );
}

/** Order the medicines from a nearby pharmacy, delivered to the home DIGIPIN or picked up. */
export function OrderPanel({ code, pharmacies, home, orders, verified }: {
  code: string;
  pharmacies: PharmacyOpt[];
  home: { lat: number; lng: number; digipin: string } | null;
  orders: RxOrder[];
  verified: boolean;
}) {
  const router = useRouter();
  const open = orders.find((o) => ["placed", "packed", "out_for_delivery"].includes(o.status));
  const [mode, setMode] = useState<"delivery" | "pickup">(home ? "delivery" : "pickup");
  const ranked = useMemo(
    () =>
      pharmacies
        .map((p) => {
          const d = home ? haversineKm(home, p) : null;
          return { ...p, d, delivers: d !== null && d <= Number(p.delivery_radius_km) };
        })
        .sort((a, b) => (a.d ?? 0) - (b.d ?? 0)),
    [pharmacies, home],
  );
  const [choice, setChoice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const selected = choice ?? ranked.find((p) => mode === "pickup" || p.delivers)?.id ?? null;

  if (open) return <div className="space-y-3">{orders.map((o) => <OrderTrack key={o.id} o={o} />)}</div>;

  return (
    <div className="space-y-3">
      {orders.map((o) => (
        <OrderTrack key={o.id} o={o} />
      ))}
      <div className="panel p-4">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1 shadow-[inset_0_0_0_1px_var(--color-line)]" role="radiogroup" aria-label="Delivery or pickup">
          {(["delivery", "pickup"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => {
                setMode(m);
                setChoice(null);
              }}
              className={`min-h-10 rounded-lg text-[0.875rem] font-medium ${mode === m ? "bg-surface shadow-[0_0_0_1px_var(--color-line),var(--shadow-sm)]" : "text-muted"}`}
            >
              {m === "delivery" ? "Deliver home" : "I’ll pick up"}
            </button>
          ))}
        </div>

        {mode === "delivery" && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-rx-soft px-3 py-2.5 text-[0.8125rem]">
            <MapPin className="size-4 shrink-0 text-rx" aria-hidden />
            {home ? (
              <span>
                To your home DIGIPIN <Digipin code={home.digipin} size="sm" label={false} />
              </span>
            ) : (
              <span>
                Set your home DIGIPIN first.{" "}
                <Link href="/patient/card" className="font-semibold underline">
                  Set it now
                </Link>
              </span>
            )}
          </div>
        )}

        <ul className="mt-3 space-y-2" role="radiogroup" aria-label="Pharmacy">
          {ranked.map((p) => {
            const disabled = mode === "delivery" && !p.delivers;
            return (
              <li key={p.id}>
                <label className={`flex cursor-pointer items-center gap-3 rounded-xl p-3 shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors has-[:checked]:bg-sunken has-[:checked]:shadow-[inset_0_0_0_1.5px_var(--color-ink)] ${disabled ? "cursor-not-allowed opacity-50" : "hover:bg-sunken"}`}>
                  <input type="radio" name="pharmacy" className="sr-only" checked={selected === p.id} disabled={disabled} onChange={() => setChoice(p.id)} />
                  <Store className="size-5 shrink-0 text-muted" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[0.9375rem] font-medium">{p.name}</span>
                    <span className="block truncate text-[0.75rem] text-muted">
                      {p.d !== null ? `${km(p.d)} away · ` : ""}
                      {disabled ? `delivers within ${p.delivery_radius_km} km` : p.hours}
                    </span>
                  </span>
                  {selected === p.id && <Check className="size-4" aria-hidden />}
                </label>
              </li>
            );
          })}
        </ul>

        {!verified && <p className="mt-3 text-[0.75rem] text-warn">This copy was read by AI, so the pharmacy will ask to see the paper prescription.</p>}
        {error && (
          <p role="alert" className="mt-3 text-[0.8125rem] font-medium text-neg">
            {error}
          </p>
        )}
        <button
          type="button"
          className="btn btn-primary btn-lg mt-4 w-full"
          disabled={pending || !selected || (mode === "delivery" && !home)}
          onClick={() => {
            setError(null);
            start(async () => {
              const r = await placeOrder({ code, pharmacyId: selected!, mode });
              if (r.ok) router.refresh();
              else setError(r.error);
            });
          }}
        >
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {mode === "delivery" ? "Order for delivery" : "Order for pickup"}
        </button>
        <p className="mt-2 text-center text-[0.6875rem] text-muted">Payment is collected by the pharmacy. Not processed in this prototype.</p>
      </div>
    </div>
  );
}
