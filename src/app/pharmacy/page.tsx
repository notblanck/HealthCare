import Link from "next/link";
import { ArrowRight, ScanLine } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ORDER_STATUS } from "@/lib/patient-data";
import { haversineKm } from "@/lib/geo";
import { dateShort, formatDigipin, km, time } from "@/lib/format";
import { istToday } from "@/lib/schedule";
import { Digipin } from "@/components/Digipin";
import { OrderActions } from "@/components/rx/OrderActions";
import { DeliveryMap } from "@/components/map/DeliveryMap";

export const metadata = { title: "Pharmacy" };

type Order = {
  id: string;
  code: string;
  mode: "delivery" | "pickup";
  status: string;
  placed_at: string;
  updated_at: string;
  deliver_digipin: string | null;
  deliver_lat: number | null;
  deliver_lng: number | null;
  deliver_address: string | null;
  patients: { name: string } | null;
  prescriptions: { code: string; doctor_name: string; verified: boolean; prescription_items: { id: string }[] } | null;
};

const OPEN = ["placed", "packed", "out_for_delivery"];

export default async function PharmacyHome() {
  const profile = await requireRole("pharmacy");
  const supabase = await createClient();
  const today = istToday();
  const [{ data: ph }, { data }, { data: disp }] = await Promise.all([
    supabase.from("pharmacies").select("id, name, lat, lng, digipin, delivery_radius_km").eq("id", profile.pharmacy_id!).single(),
    supabase
      .from("pharmacy_orders")
      .select("id, code, mode, status, placed_at, updated_at, deliver_digipin, deliver_lat, deliver_lng, deliver_address, patients(name), prescriptions(code, doctor_name, verified, prescription_items(id))")
      .eq("pharmacy_id", profile.pharmacy_id!)
      .order("placed_at", { ascending: false })
      .limit(50),
    supabase.from("dispensations").select("id, dispensed_at").eq("pharmacy_id", profile.pharmacy_id!).gte("dispensed_at", `${today}T00:00:00+05:30`),
  ]);
  const orders = (data ?? []) as unknown as Order[];
  const open = orders.filter((o) => OPEN.includes(o.status));
  const done = orders.filter((o) => !OPEN.includes(o.status)).slice(0, 10);
  const here = { lat: ph!.lat as number, lng: ph!.lng as number };
  const drops = orders
    .filter((o) => o.mode === "delivery" && o.deliver_lat != null && o.status !== "cancelled")
    .slice(0, 20)
    .map((o) => ({ lat: o.deliver_lat!, lng: o.deliver_lng!, label: `${o.patients?.name?.split(" ")[0]} · ${formatDigipin(o.deliver_digipin)}`, done: !OPEN.includes(o.status) }));

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[1.875rem] font-semibold tracking-[-0.03em]">{ph?.name}</h1>
          <p className="mt-1 flex items-center gap-2 text-muted">
            Pharmacy DIGIPIN <Digipin code={ph?.digipin} size="sm" label={false} /> · delivers within {ph?.delivery_radius_km} km
          </p>
        </div>
        <Link href="/pharmacy/scan" className="btn btn-primary btn-lg">
          <ScanLine className="size-4" aria-hidden /> Scan a prescription
        </Link>
      </header>

      <section className="grid gap-3 sm:grid-cols-4">
        {[
          { k: "New orders", v: open.filter((o) => o.status === "placed").length, s: "to check and pack" },
          { k: "To deliver", v: open.filter((o) => o.mode === "delivery" && o.status !== "placed").length, s: "packed or on the way" },
          { k: "Ready for pickup", v: open.filter((o) => o.mode === "pickup" && o.status === "packed").length, s: "waiting at the counter" },
          { k: "Lines dispensed today", v: disp?.length ?? 0, s: "recorded against prescriptions" },
        ].map((c) => (
          <div key={c.k} className="panel p-4">
            <p className="text-[0.8125rem] text-muted">{c.k}</p>
            <p className="num mt-1 text-[2rem] font-semibold leading-none tracking-[-0.03em]">{c.v}</p>
            <p className="mt-1.5 text-[0.75rem] text-muted">{c.s}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <section>
          <h2 className="mb-3 text-[1.125rem] font-semibold">Open orders</h2>
          {open.length === 0 ? (
            <div className="panel p-6 text-center text-muted">No open orders. New ones appear here when a patient orders from their phone.</div>
          ) : (
            <ul className="space-y-3">
              {open.map((o) => {
                const d = o.deliver_lat != null ? haversineKm(here, { lat: o.deliver_lat, lng: o.deliver_lng! }) : null;
                return (
                  <li key={o.id} className="panel p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold">
                          {o.patients?.name} <span className="font-mono text-[0.8125rem] font-normal text-muted">· {o.code}</span>
                        </p>
                        <p className="text-[0.8125rem] text-muted">
                          {o.prescriptions?.prescription_items.length} medicines · {o.prescriptions?.doctor_name} · placed {o.placed_at.slice(0, 10) === today ? time(o.placed_at) : dateShort(o.placed_at)}
                        </p>
                      </div>
                      <span className={`badge badge-${ORDER_STATUS[o.status].tone}`}>{o.mode === "pickup" && o.status === "packed" ? "Ready for pickup" : ORDER_STATUS[o.status].label}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                      {o.mode === "delivery" ? (
                        <div className="text-[0.8125rem]">
                          <Digipin code={o.deliver_digipin} />
                          <p className="text-muted">
                            {d !== null ? `${km(d)} · ` : ""}
                            {o.deliver_address}
                          </p>
                        </div>
                      ) : (
                        <p className="text-[0.8125rem] text-muted">Pickup at the counter</p>
                      )}
                      <div className="flex items-center gap-2">
                        {o.prescriptions && (
                          <Link href={`/rx/${o.prescriptions.code}`} className="btn btn-secondary btn-sm">
                            {o.status === "placed" ? "Check and dispense" : "Prescription"} <ArrowRight className="size-4" aria-hidden />
                          </Link>
                        )}
                        {o.status !== "placed" && <OrderActions id={o.id} status={o.status} mode={o.mode} compact />}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {done.length > 0 && (
            <>
              <h2 className="mb-3 mt-8 text-[1.125rem] font-semibold">Recently completed</h2>
              <div className="panel overflow-x-auto">
                <table className="tbl">
                  <tbody>
                    {done.map((o) => (
                      <tr key={o.id}>
                        <td className="font-medium">{o.patients?.name}</td>
                        <td className="font-mono text-[0.8125rem] text-muted">{o.code}</td>
                        <td className="text-muted">{o.mode === "delivery" ? formatDigipin(o.deliver_digipin) : "Pickup"}</td>
                        <td className="num text-muted">{dateShort(o.updated_at)}</td>
                        <td className="r">
                          <span className={`badge badge-${ORDER_STATUS[o.status].tone}`}>{ORDER_STATUS[o.status].label}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        <section>
          <h2 className="mb-3 text-[1.125rem] font-semibold">Deliveries by DIGIPIN</h2>
          <div className="panel p-2">
            <DeliveryMap center={{ ...here, label: ph?.name ?? "" }} radiusKm={Number(ph?.delivery_radius_km ?? 5)} drops={drops} />
          </div>
          <p className="mt-2 text-[0.75rem] text-muted">Each point is the 4 m square of the patient&rsquo;s gate, decoded from their DIGIPIN. Grey: delivered.</p>
        </section>
      </div>
    </div>
  );
}
