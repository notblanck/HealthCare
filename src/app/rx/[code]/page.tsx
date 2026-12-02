import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, BadgeCheck, CalendarPlus, ChevronLeft, FlaskConical, Printer, ShieldAlert, Sparkles, Stethoscope } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getProfile, HOME } from "@/lib/auth";
import { normRxView, SEX, type RxView } from "@/lib/rx-types";
import { normaliseRxCode, formatRxCode } from "@/lib/rx";
import { adherence, addDays, bySlot, courseEnd, dosesForDay, istToday, qtyLabel, type DoseLog } from "@/lib/schedule";
import { clock, dateDay, dateLong, plural } from "@/lib/format";
import { Logo } from "@/components/Logo";
import { Digipin } from "@/components/Digipin";
import { SlotIcon, SLOT_NAME } from "@/components/Slot";
import { MedicineCard } from "@/components/rx/MedicineCard";
import { Settled } from "@/components/rx/Settled";
import { OrderPanel, type PharmacyOpt } from "@/components/rx/OrderPanel";
import { DispensePanel } from "@/components/rx/DispensePanel";
import { OrderActions } from "@/components/rx/OrderActions";
import { VisitCard } from "@/components/patient/VisitCard";
import { ORDER_STATUS } from "@/lib/patient-data";

export const metadata = { title: "Prescription" };

export default async function RxPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ new?: string }> }) {
  const { code: raw } = await params;
  const { new: isNew } = await searchParams;
  const code = normaliseRxCode(raw);
  if (!code) notFound();
  const profile = await getProfile();
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_rx", { p_code: code });
  const back = profile ? HOME[profile.role] : "/login";

  if (!data || (data as { denied?: boolean }).denied) {
    return (
      <Frame back={back} wide={false}>
        <div className="panel p-6 text-center">
          <ShieldAlert className="mx-auto size-8 text-muted" aria-hidden />
          <p className="mt-3 font-semibold">{data ? "This prescription isn’t yours" : "Prescription not found"}</p>
          <p className="mt-1 text-[0.875rem] text-muted">
            {data ? "Prescriptions open only for the patient, the prescribing clinic, and a pharmacy filling it." : `No prescription has the code ${formatRxCode(code)}.`}
          </p>
        </div>
      </Frame>
    );
  }

  const v = normRxView(data as RxView);
  const today = istToday();
  const { rx, items, patient } = v;

  // first open from a link (e.g. a phone camera opened the slip QR): record receipt
  if (v.viewer === "patient" && !rx.received_at) await supabase.rpc("receive_prescription", { p_code: code });
  const justAdded = v.viewer === "patient" && (isNew === "1" || !rx.received_at);

  let logs: DoseLog[] = [];
  if (v.viewer !== "pharmacy") {
    const r = await supabase.from("dose_logs").select("item_id, dose_on, slot, status").in("item_id", items.map((i) => i.id));
    logs = (r.data ?? []) as DoseLog[];
  }
  const end = courseEnd(items);
  const todays = bySlot(dosesForDay(items, today));
  const adh = (id: string) => {
    const it = items.find((i) => i.id === id)!;
    const last = end && end < today ? end : addDays(today, -1);
    return last < it.start_on ? null : adherence([it], logs, it.start_on, last).pct;
  };

  return (
    <Frame back={back} wide={v.viewer === "pharmacy"}>
      {justAdded && <Settled count={items.length} doctor={rx.doctor_name} />}

      <div className={v.viewer === "pharmacy" ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]" : "space-y-5"}>
        <div className="space-y-5">
          {/* header */}
          <section className="panel p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[0.8125rem] font-medium text-muted">Prescription · {dateLong(rx.issued_on)}</p>
                <h1 className="mt-0.5 text-[1.25rem] font-semibold leading-snug tracking-[-0.02em]">{rx.diagnosis ?? "Prescription"}</h1>
                <p className="mt-1 flex items-center gap-1.5 text-[0.875rem] text-ink-2">
                  <Stethoscope className="size-4 shrink-0 text-muted" aria-hidden />
                  {rx.doctor_name}
                  {rx.clinic_name ? ` · ${rx.clinic_name}` : ""}
                </p>
                {rx.doctor_meta && <p className="text-[0.75rem] text-muted">{rx.doctor_meta}</p>}
              </div>
              <span className="shrink-0 rounded-lg bg-sunken px-2 py-1 font-mono text-[0.8125rem] font-semibold tracking-[0.08em]">{formatRxCode(rx.code)}</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {rx.verified ? (
                <span className="badge badge-pos">
                  <BadgeCheck className="size-3.5" aria-hidden /> Issued by the doctor on Scripd
                </span>
              ) : (
                <span className="badge badge-warn">
                  <Sparkles className="size-3.5" aria-hidden /> Read from a photo by AI · not verified
                </span>
              )}
              <span className="badge badge-neutral">{plural(items.length, "medicine")}</span>
              <span className="badge badge-neutral">{end ? `Course ends ${dateDay(end)}` : "Includes ongoing medicine"}</span>
            </div>
          </section>

          {/* patient strip for doctor/pharmacy */}
          {v.viewer !== "patient" && (
            <section className="panel flex flex-wrap items-center gap-x-6 gap-y-2 p-4 text-[0.875rem]">
              <div>
                <p className="text-[0.75rem] text-muted">Patient</p>
                <p className="font-semibold">
                  {patient.name} <span className="font-normal text-muted">· {patient.age} y · {SEX[patient.sex]}</span>
                </p>
              </div>
              <div>
                <p className="text-[0.75rem] text-muted">Allergies</p>
                <p className={patient.allergies.length ? "font-semibold text-neg" : ""}>{patient.allergies.length ? patient.allergies.join(", ") : "None recorded"}</p>
              </div>
              {patient.home_digipin && (
                <div>
                  <p className="text-[0.75rem] text-muted">Home DIGIPIN</p>
                  <Digipin code={patient.home_digipin} size="sm" />
                </div>
              )}
              {patient.caregiver_note && <p className="basis-full text-[0.8125rem] text-muted">{patient.caregiver_note}</p>}
            </section>
          )}

          {!rx.verified && v.viewer === "pharmacy" && (
            <p className="flex gap-2 rounded-xl bg-warn-soft px-4 py-3 text-[0.875rem] text-warn">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              The patient saved this from a photo, and AI read it. Check it against the original paper prescription before dispensing.
            </p>
          )}

          {v.viewer === "pharmacy" ? (
            <DispensePanel key={items.map((i) => i.dispensed).join("-")} code={rx.code} items={items} />
          ) : (
            <>
              {/* today, at a glance */}
              {todays.length > 0 && (
                <section className="panel p-4">
                  <h2 className="font-semibold">Each day</h2>
                  <ul className="mt-3 space-y-3">
                    {todays.map((g) => (
                      <li key={g.slot} className="flex gap-3">
                        <SlotIcon slot={g.slot} />
                        <div className="min-w-0 flex-1">
                          <p className="text-[0.8125rem] font-semibold text-ink-2">{SLOT_NAME[g.slot]}</p>
                          <ul className="text-[0.875rem]">
                            {g.doses.map((d) => (
                              <li key={d.item.id} className="flex justify-between gap-3 py-0.5">
                                <span className="truncate">
                                  {d.item.name} <span className="text-muted">· {qtyLabel(d.item, d.qty)}</span>
                                </span>
                                <span className="num shrink-0 text-muted">
                                  {d.label.replace(/^(Before|After|With) /, "$1 ")} · {clock(d.time)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </li>
                    ))}
                  </ul>
                  {v.viewer === "patient" && (
                    <a href={`/rx/${rx.code}/ics`} className="btn btn-secondary mt-4 w-full">
                      <CalendarPlus className="size-4" aria-hidden /> Add reminders to my calendar
                    </a>
                  )}
                </section>
              )}

              <section className="space-y-3">
                <h2 className="text-[1.0625rem] font-semibold">Medicines</h2>
                {items.map((i) => (
                  <MedicineCard key={i.id} item={i} today={today} adherencePct={adh(i.id)} />
                ))}
              </section>
            </>
          )}

          {(rx.advice || rx.tests.length > 0) && (
            <section className="panel space-y-4 p-4">
              {rx.advice && (
                <div>
                  <h2 className="text-[0.875rem] font-semibold">Doctor&rsquo;s advice</h2>
                  <p className="mt-1 text-[0.9375rem] leading-relaxed text-ink-2">{rx.advice}</p>
                </div>
              )}
              {rx.tests.length > 0 && (
                <div>
                  <h2 className="flex items-center gap-1.5 text-[0.875rem] font-semibold">
                    <FlaskConical className="size-4 text-muted" aria-hidden /> Tests before the next visit
                  </h2>
                  <ul className="mt-1.5 flex flex-wrap gap-2">
                    {rx.tests.map((t) => (
                      <li key={t} className="badge badge-neutral h-7 px-2.5 text-[0.8125rem] font-medium">
                        {t}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {rx.follow_up_on && v.viewer !== "pharmacy" && (
            <VisitCard
              on={rx.follow_up_on}
              note={rx.follow_up_note}
              doctor={rx.doctor_name}
              clinicName={rx.clinic_name}
              clinic={v.clinic ? { id: "", ...v.clinic } : null}
              today={today}
            />
          )}
        </div>

        <aside className="space-y-5">
          {v.viewer === "patient" && <PatientOrders code={rx.code} orders={v.orders} verified={rx.verified} />}
          {v.viewer === "pharmacy" && <PharmacyOrders orders={v.orders} />}
          {v.viewer !== "pharmacy" && rx.verified && (
            <Link href={`/slip/${rx.code}`} className="btn btn-ghost w-full">
              <Printer className="size-4" aria-hidden /> {v.viewer === "doctor" ? "Print the slip" : "Show the paper slip"}
            </Link>
          )}
        </aside>
      </div>
    </Frame>
  );
}

async function PatientOrders({ code, orders, verified }: { code: string; orders: RxView["orders"]; verified: boolean }) {
  const supabase = await createClient();
  const profile = await getProfile();
  const [ph, pt] = await Promise.all([
    supabase.from("pharmacies").select("id, name, address, hours, digipin, lat, lng, delivery_radius_km"),
    supabase.from("patients").select("home_lat, home_lng, home_digipin").eq("id", profile!.patient_id!).single(),
  ]);
  const home = pt.data?.home_lat != null ? { lat: pt.data.home_lat as number, lng: pt.data.home_lng as number, digipin: pt.data.home_digipin as string } : null;
  return (
    <section>
      <h2 className="mb-3 text-[1.0625rem] font-semibold">Get the medicines</h2>
      <OrderPanel code={code} pharmacies={(ph.data ?? []) as PharmacyOpt[]} home={home} orders={orders} verified={verified} />
    </section>
  );
}

function PharmacyOrders({ orders }: { orders: RxView["orders"] }) {
  return (
    <section className="panel overflow-hidden">
      <h2 className="border-b border-line px-4 py-3 font-semibold">Orders at your pharmacy</h2>
      {orders.length === 0 ? (
        <p className="px-4 py-4 text-[0.875rem] text-muted">Walk-in: no online order for this prescription.</p>
      ) : (
        <ul className="rows">
          {orders.map((o) => (
            <li key={o.id} className="space-y-2 px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[0.8125rem] font-semibold">{o.code}</p>
                <span className={`badge badge-${ORDER_STATUS[o.status].tone}`}>{ORDER_STATUS[o.status].label}</span>
              </div>
              <p className="text-[0.8125rem] text-muted">{o.mode === "delivery" ? "Deliver to" : "Pickup at the counter"}</p>
              {o.mode === "delivery" && <Digipin code={o.deliver_digipin} />}
              <OrderActions id={o.id} status={o.status} mode={o.mode} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Frame({ back, wide, children }: { back: string; wide: boolean; children: React.ReactNode }) {
  return (
    <main className={`mx-auto w-full flex-1 px-4 py-5 ${wide ? "max-w-6xl sm:px-6" : "max-w-[30rem]"}`}>
      <div className="mb-4 flex items-center justify-between">
        <Link href={back} className="btn btn-ghost -ml-2.5 px-2">
          <ChevronLeft className="size-5" aria-hidden /> Back
        </Link>
        <Logo size={24} />
      </div>
      {children}
    </main>
  );
}
