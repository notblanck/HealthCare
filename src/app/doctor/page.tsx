import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { adherence, addDays, followUp, istToday, type DoseLog, type Item } from "@/lib/schedule";
import { dateDay, dateShort, greeting, time, weekday } from "@/lib/format";
import { normItem } from "@/lib/patient-data";

export const metadata = { title: "Doctor" };

type Row = {
  id: string;
  code: string;
  issued_on: string;
  created_at: string;
  diagnosis: string | null;
  follow_up_on: string | null;
  received_at: string | null;
  patients: { name: string; birth_year: number; sex: string } | null;
  prescription_items: Item[];
  dispensations: { id: string }[];
};

export default async function DoctorHome() {
  const profile = await requireRole("doctor");
  const supabase = await createClient();
  const today = istToday();
  const { data: doc } = await supabase.from("doctors").select("clinic_id, name").eq("id", profile.doctor_id!).single();
  const { data } = await supabase
    .from("prescriptions")
    .select("id, code, issued_on, created_at, diagnosis, follow_up_on, received_at, patients(name, birth_year, sex), prescription_items(*), dispensations(id)")
    .eq("clinic_id", doc!.clinic_id)
    .gte("issued_on", addDays(today, -90))
    .order("created_at", { ascending: false });
  const rows = ((data ?? []) as unknown as Row[]).map((r) => ({ ...r, prescription_items: r.prescription_items.map(normItem) }));
  const ids = rows.flatMap((r) => r.prescription_items.map((i) => i.id));
  const { data: logData } = ids.length ? await supabase.from("dose_logs").select("item_id, dose_on, slot, status").in("item_id", ids) : { data: [] };
  const logs = (logData ?? []) as DoseLog[];

  const issuedToday = rows.filter((r) => r.issued_on === today);
  const followUps = rows
    .filter((r) => r.follow_up_on && r.follow_up_on >= addDays(today, -14) && r.follow_up_on <= addDays(today, 7))
    .sort((a, b) => a.follow_up_on!.localeCompare(b.follow_up_on!));
  const overdue = followUps.filter((r) => r.follow_up_on! < today);
  const adh = (r: Row) => {
    const start = r.issued_on;
    const end = addDays(today, -1);
    return end < start ? null : adherence(r.prescription_items, logs, start, end);
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[0.875rem] text-muted">{weekday()}</p>
          <h1 className="text-[1.875rem] font-semibold tracking-[-0.03em]">
            {greeting()}, Dr. {(doc?.name ?? "").split(" ").pop()}
          </h1>
        </div>
        <Link href="/doctor/new" className="btn btn-primary btn-lg">
          <Plus className="size-4" aria-hidden /> New prescription
        </Link>
      </header>

      <section className="grid gap-3 sm:grid-cols-4">
        {[
          { k: "Prescriptions today", v: issuedToday.length, s: `${issuedToday.filter((r) => r.received_at).length} opened on the patient's phone` },
          { k: "Follow-ups this week", v: followUps.filter((r) => r.follow_up_on! >= today).length, s: "today to 7 days ahead" },
          { k: "Overdue follow-ups", v: overdue.length, s: "patients who haven't come back", tone: overdue.length ? "text-neg" : "" },
          { k: "Last 90 days", v: rows.length, s: "prescriptions issued here" },
        ].map((c) => (
          <div key={c.k} className="panel p-4">
            <p className="text-[0.8125rem] text-muted">{c.k}</p>
            <p className={`num mt-1 text-[2rem] font-semibold leading-none tracking-[-0.03em] ${c.tone ?? ""}`}>{c.v}</p>
            <p className="mt-1.5 text-[0.75rem] text-muted">{c.s}</p>
          </div>
        ))}
      </section>

      <section>
        <h2 className="mb-3 text-[1.125rem] font-semibold">Follow-ups</h2>
        <div className="panel overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Due</th>
                <th>Patient</th>
                <th>For</th>
                <th className="r">Doses taken since visit</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {followUps.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-muted">
                    No follow-ups in the last two weeks or the coming week.
                  </td>
                </tr>
              )}
              {followUps.map((r) => {
                const f = followUp(r.follow_up_on, today)!;
                const a = adh(r);
                return (
                  <tr key={r.id}>
                    <td>
                      <span className="font-medium">{dateDay(r.follow_up_on!)}</span>
                      <span className={`ml-2 badge ${f.kind === "overdue" ? "badge-neg" : f.kind === "today" ? "badge-warn" : "badge-neutral"}`}>
                        {f.kind === "overdue" ? `${f.days}d overdue` : f.kind === "today" ? "Today" : f.kind === "tomorrow" ? "Tomorrow" : `in ${f.days}d`}
                      </span>
                    </td>
                    <td className="font-medium">{r.patients?.name}</td>
                    <td className="text-ink-2">{r.diagnosis}</td>
                    <td className="r num">
                      {a?.pct == null ? (
                        <span className="text-muted">—</span>
                      ) : (
                        <span className={a.pct >= 90 ? "text-pos" : a.pct >= 70 ? "text-warn" : "text-neg"}>
                          {a.pct}% <span className="text-muted">({a.taken}/{a.due})</span>
                        </span>
                      )}
                    </td>
                    <td className="r">
                      <Link href={`/rx/${r.code}`} className="btn btn-ghost btn-sm">
                        Open <ArrowRight className="size-4" aria-hidden />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-[1.125rem] font-semibold">Recent prescriptions</h2>
        <div className="panel overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Issued</th>
                <th>Patient</th>
                <th>Diagnosis</th>
                <th>Medicines</th>
                <th>Patient app</th>
                <th>Pharmacy</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 12).map((r) => (
                <tr key={r.id}>
                  <td className="num whitespace-nowrap">
                    {r.issued_on === today ? `Today, ${time(r.created_at)}` : dateShort(r.issued_on)}
                  </td>
                  <td className="font-medium">{r.patients?.name}</td>
                  <td className="max-w-[16rem] truncate text-ink-2">{r.diagnosis}</td>
                  <td className="max-w-[16rem] truncate text-muted">{r.prescription_items.map((i) => i.name).join(", ")}</td>
                  <td>{r.received_at ? <span className="badge badge-pos">Opened</span> : <span className="badge badge-neutral">Not yet</span>}</td>
                  <td>{r.dispensations.length ? <span className="badge badge-pos">Dispensed</span> : <span className="badge badge-neutral">Not yet</span>}</td>
                  <td className="r">
                    <Link href={`/slip/${r.code}`} className="btn btn-ghost btn-sm">
                      Slip
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
