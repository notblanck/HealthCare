"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { AlertTriangle, Check, Loader2, Plus, Printer, Search, Trash2, X } from "lucide-react";
import { findPatients, issuePrescription, type PatientHit, type RxInput } from "@/app/actions/doctor";
import { allergyClash } from "@/lib/allergy";
import { addDays, FOOD_LABEL, frequency, istToday, pattern, type Food } from "@/lib/schedule";
import { dateDay } from "@/lib/format";
import { formatRxCode } from "@/lib/rx";
import { PatternDots } from "@/components/Slot";
import { Digipin } from "@/components/Digipin";

export type Formulary = { id: string; generic: string; strength: string; form: string; purpose: string };
type Line = RxInput["items"][number] & { key: string; purpose?: string };

const DOSE_FOR: Record<string, string> = {
  tablet: "1 tablet", capsule: "1 capsule", syrup: "5 ml", drops: "1 drop", inhaler: "2 puffs", gel: "Apply a thin layer", ointment: "Apply a thin layer", sachet: "1 sachet", mouthwash: "10 ml gargle", injection: "1 injection",
};
const PATTERNS: [string, number, number, number][] = [
  ["1-0-0", 1, 0, 0],
  ["0-0-1", 0, 0, 1],
  ["1-0-1", 1, 0, 1],
  ["1-1-1", 1, 1, 1],
];
const DAYS = [3, 5, 7, 10, 15, 30];
const TESTS = ["Complete blood count (CBC)", "HbA1c", "Fasting blood sugar", "Fasting lipid profile", "Thyroid stimulating hormone (TSH)", "Serum creatinine", "Liver function test", "Urine routine", "Chest X-ray", "Dengue NS1 antigen"];
const SEXES: Record<string, string> = { F: "F", M: "M", O: "O" };

let seq = 0;
const newLine = (m: Partial<Line> & { name: string }): Line => ({
  key: `l${++seq}`, medicine_id: null, strength: null, form: "tablet", dose: "1 tablet", morning: 1, afternoon: 0, night: 1, sos: false, food: "after", days: 5, instructions: null, ...m,
});

export function NewRxForm({ formulary }: { formulary: Formulary[] }) {
  const today = istToday();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<PatientHit[]>([]);
  const [patient, setPatient] = useState<PatientHit | null>(null);
  const [diagnosis, setDiagnosis] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [medQ, setMedQ] = useState("");
  const [advice, setAdvice] = useState("");
  const [tests, setTests] = useState<string[]>([]);
  const [testQ, setTestQ] = useState("");
  const [fu, setFu] = useState<string | null>(null);
  const [fuNote, setFuNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (patient || q.trim().length < 2) return;
    const t = setTimeout(() => findPatients(q).then(setHits), 200);
    return () => clearTimeout(t);
  }, [q, patient]);

  const medHits = useMemo(() => {
    const s = medQ.trim().toLowerCase();
    if (s.length < 2) return [];
    return formulary.filter((m) => m.generic.toLowerCase().includes(s)).slice(0, 8);
  }, [medQ, formulary]);

  const set = (key: string, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const maxDays = lines.reduce((m, l) => Math.max(m, l.days ?? 0), 0);

  function addMed(m: Formulary) {
    setLines((ls) => [...ls, newLine({ medicine_id: m.id, name: m.generic, strength: m.strength, form: m.form, dose: DOSE_FOR[m.form] ?? "1 tablet", purpose: m.purpose, ...(m.form === "inhaler" ? { food: "any" as Food } : {}) })]);
    setMedQ("");
  }

  if (issued) {
    return (
      <div className="panel mx-auto max-w-lg p-8 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-rx text-white">
          <Check className="size-7" strokeWidth={3} aria-hidden />
        </span>
        <h2 className="mt-4 text-[1.5rem] font-semibold tracking-[-0.02em]">Prescription issued</h2>
        <p className="mt-1 text-muted">
          {patient?.name} can scan the slip, or type the code <span className="font-mono font-semibold text-ink">{formatRxCode(issued)}</span>.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href={`/slip/${issued}`} className="btn btn-primary">
            <Printer className="size-4" aria-hidden /> Print the slip
          </Link>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setIssued(null);
              setPatient(null);
              setQ("");
              setLines([]);
              setDiagnosis("");
              setAdvice("");
              setTests([]);
              setFu(null);
              setFuNote("");
            }}
          >
            Next patient
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]"
      onSubmit={(e) => {
        e.preventDefault();
        if (!patient) return setError("Choose the patient first.");
        setError(null);
        start(async () => {
          const r = await issuePrescription({
            patient_id: patient.id,
            diagnosis,
            advice,
            tests,
            follow_up_on: fu,
            follow_up_note: fuNote,
            items: lines.map((l) => ({ medicine_id: l.medicine_id, name: l.name, strength: l.strength, form: l.form, dose: l.dose, morning: l.morning, afternoon: l.afternoon, night: l.night, sos: l.sos, food: l.food, days: l.days, instructions: l.instructions })),
          });
          if (r.ok) setIssued(r.code);
          else setError(r.error);
        });
      }}
    >
      <div className="space-y-5">
        {/* patient */}
        <section className="panel p-5">
          <h2 className="font-semibold">Patient</h2>
          {patient ? (
            <div className="mt-3 flex flex-wrap items-start gap-4 rounded-xl bg-sunken p-4">
              <div className="min-w-0 flex-1">
                <p className="text-[1.0625rem] font-semibold">
                  {patient.name} <span className="font-normal text-muted">· {patient.age} y · {SEXES[patient.sex]} · ••{patient.phone_last4}</span>
                </p>
                {patient.caregiver_note && <p className="text-[0.8125rem] text-muted">{patient.caregiver_note}</p>}
                <div className="mt-2 flex flex-wrap gap-2 text-[0.8125rem]">
                  {patient.allergies.length > 0 ? (
                    <span className="badge badge-neg">Allergic to {patient.allergies.join(", ")}</span>
                  ) : (
                    <span className="badge badge-neutral">No known allergies</span>
                  )}
                  {patient.conditions.map((c) => (
                    <span key={c} className="badge badge-neutral">
                      {c}
                    </span>
                  ))}
                  {patient.home_digipin && (
                    <span className="badge badge-neutral">
                      <Digipin code={patient.home_digipin} size="sm" />
                    </span>
                  )}
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPatient(null)}>
                Change
              </button>
            </div>
          ) : (
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <input autoFocus className="field pl-9" placeholder="Name or last 4+ digits of phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find patient" />
              {hits.length > 0 && q.trim().length >= 2 && (
                <ul className="panel absolute inset-x-0 top-full z-20 mt-1 overflow-hidden shadow-[var(--shadow-lg)]">
                  {hits.map((h) => (
                    <li key={h.id}>
                      <button type="button" className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-sunken" onClick={() => setPatient(h)}>
                        <span>
                          <span className="font-medium">{h.name}</span> <span className="text-muted">· {h.age} y · {SEXES[h.sex]}</span>
                        </span>
                        <span className="num text-[0.8125rem] text-muted">••{h.phone_last4}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-[0.75rem] text-muted">Try &ldquo;Ravi&rdquo;, &ldquo;Arun&rdquo; or &ldquo;Lakshmi&rdquo;.</p>
            </div>
          )}
          <label className="mt-4 block">
            <span className="label">Diagnosis</span>
            <input className="field" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} maxLength={200} placeholder="e.g. Acute pharyngitis" />
          </label>
        </section>

        {/* medicines */}
        <section className="panel p-5">
          <h2 className="font-semibold">Medicines</h2>
          <ul className="mt-3 space-y-3">
            {lines.map((l, n) => {
              const clash = patient ? allergyClash(patient.allergies, l.name) : null;
              return (
                <li key={l.key} className={`rounded-xl p-4 shadow-[inset_0_0_0_1px_var(--color-line)] ${clash ? "bg-neg-soft/50 shadow-[inset_0_0_0_1.5px_#f1c3bf]" : ""}`}>
                  <div className="flex items-start gap-3">
                    <span className="num mt-0.5 text-[0.875rem] text-muted">{n + 1}.</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">
                        {l.name} <span className="font-medium text-muted">{l.strength}</span> <span className="text-[0.8125rem] font-normal capitalize text-muted">· {l.form}</span>
                      </p>
                      {l.purpose && <p className="text-[0.8125rem] text-muted">{l.purpose}</p>}
                      {clash && (
                        <p className="mt-1 flex items-center gap-1.5 text-[0.8125rem] font-semibold text-neg">
                          <AlertTriangle className="size-4" aria-hidden /> {clash}
                        </p>
                      )}
                    </div>
                    <button type="button" aria-label={`Remove ${l.name}`} className="btn btn-ghost btn-sm size-9 px-0" onClick={() => setLines(lines.filter((x) => x.key !== l.key))}>
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>

                  <div className="mt-3 grid gap-3 pl-6 sm:grid-cols-2">
                    <div>
                      <span className="label">When</span>
                      <div className="flex flex-wrap gap-1.5">
                        {PATTERNS.map(([p, m, a, ni]) => {
                          const on = !l.sos && l.morning === m && l.afternoon === a && l.night === ni;
                          return (
                            <button key={p} type="button" aria-pressed={on} onClick={() => set(l.key, { morning: m, afternoon: a, night: ni, sos: false })} className={`btn btn-sm font-mono ${on ? "btn-primary" : "btn-secondary"}`}>
                              {p}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          aria-pressed={l.sos && l.morning + l.afternoon + l.night === 0}
                          onClick={() => set(l.key, { morning: 0, afternoon: 0, night: 0, sos: true, days: l.days })}
                          className={`btn btn-sm ${l.sos && l.morning + l.afternoon + l.night === 0 ? "btn-primary" : "btn-secondary"}`}
                        >
                          SOS
                        </button>
                      </div>
                      <div className="mt-2 flex items-center gap-2 text-[0.75rem] text-muted">
                        <PatternDots morning={l.morning} afternoon={l.afternoon} night={l.night} />
                        {(["morning", "afternoon", "night"] as const).map((s) => (
                          <input
                            key={s}
                            type="number"
                            min={0}
                            max={4}
                            step={0.5}
                            aria-label={s}
                            value={l[s]}
                            onChange={(e) => set(l.key, { [s]: Math.max(0, Math.min(4, Number(e.target.value) || 0)) } as Partial<Line>)}
                            className="field num min-h-8 w-12 px-1 text-center text-[0.8125rem]"
                          />
                        ))}
                        <span>{frequency(l)}</span>
                      </div>
                    </div>
                    <div>
                      <span className="label">Food</span>
                      <select className="field min-h-10 text-[0.875rem]" value={l.food} onChange={(e) => set(l.key, { food: e.target.value as Food })}>
                        {(Object.keys(FOOD_LABEL) as Food[]).map((f) => (
                          <option key={f} value={f}>
                            {FOOD_LABEL[f]}
                          </option>
                        ))}
                      </select>
                      <label className="mt-2 block">
                        <span className="sr-only">Dose per time</span>
                        <input className="field min-h-10 text-[0.875rem]" value={l.dose} onChange={(e) => set(l.key, { dose: e.target.value })} maxLength={40} placeholder="Dose per time" />
                      </label>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="label">For how long</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {DAYS.map((d) => (
                          <button key={d} type="button" aria-pressed={l.days === d} onClick={() => set(l.key, { days: d })} className={`btn btn-sm ${l.days === d ? "btn-primary" : "btn-secondary"}`}>
                            {d} days
                          </button>
                        ))}
                        <button type="button" aria-pressed={l.days === null} onClick={() => set(l.key, { days: null })} className={`btn btn-sm ${l.days === null ? "btn-primary" : "btn-secondary"}`}>
                          Ongoing
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          aria-label="Custom days"
                          value={l.days ?? ""}
                          onChange={(e) => set(l.key, { days: e.target.value ? Math.max(1, Math.min(365, Number(e.target.value))) : null })}
                          className="field num min-h-9 w-20 px-2 text-center text-[0.875rem]"
                        />
                        {l.days && <span className="text-[0.8125rem] text-muted">last dose {dateDay(addDays(today, l.days - 1))}</span>}
                      </div>
                    </div>
                    <input className="field min-h-10 text-[0.875rem] sm:col-span-2" value={l.instructions ?? ""} onChange={(e) => set(l.key, { instructions: e.target.value || null })} maxLength={200} placeholder="Instructions for the patient (optional)" />
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="relative mt-3">
            <Plus className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input className="field pl-9" value={medQ} onChange={(e) => setMedQ(e.target.value)} placeholder="Add medicine by generic name, e.g. paracetamol" aria-label="Add medicine" />
            {medQ.trim().length >= 2 && (
              <ul className="panel absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-auto shadow-[var(--shadow-lg)]">
                {medHits.map((m) => (
                  <li key={m.id}>
                    <button type="button" className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-sunken" onClick={() => addMed(m)}>
                      <span>
                        <span className="font-medium">{m.generic}</span> <span className="text-muted">{m.strength}</span>
                        <span className="block text-[0.75rem] text-muted">{m.purpose}</span>
                      </span>
                      <span className="badge badge-neutral capitalize">{m.form}</span>
                    </button>
                  </li>
                ))}
                <li>
                  <button
                    type="button"
                    className="w-full px-4 py-2.5 text-left text-[0.875rem] text-accent hover:bg-sunken"
                    onClick={() => {
                      setLines([...lines, newLine({ name: medQ.trim().slice(0, 80) })]);
                      setMedQ("");
                    }}
                  >
                    Add &ldquo;{medQ.trim()}&rdquo; as typed
                  </button>
                </li>
              </ul>
            )}
          </div>
        </section>

        {/* advice, tests, follow-up */}
        <section className="panel space-y-4 p-5">
          <label className="block">
            <span className="label">Advice</span>
            <textarea className="field" rows={3} value={advice} onChange={(e) => setAdvice(e.target.value)} maxLength={600} placeholder="Diet, rest, warning signs to come back for" />
          </label>
          <div>
            <span className="label">Tests</span>
            <div className="flex flex-wrap gap-1.5">
              {tests.map((t) => (
                <span key={t} className="badge badge-accent h-8 pl-3 pr-1 text-[0.8125rem]">
                  {t}
                  <button type="button" aria-label={`Remove ${t}`} className="grid size-6 place-items-center rounded-full hover:bg-accent/10" onClick={() => setTests(tests.filter((x) => x !== t))}>
                    <X className="size-3.5" aria-hidden />
                  </button>
                </span>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {TESTS.filter((t) => !tests.includes(t))
                .slice(0, 6)
                .map((t) => (
                  <button key={t} type="button" className="btn btn-secondary btn-sm" onClick={() => setTests([...tests, t])}>
                    <Plus className="size-3.5" aria-hidden /> {t}
                  </button>
                ))}
              <input
                className="field min-h-9 w-48 text-[0.875rem]"
                value={testQ}
                placeholder="Other test, press Enter"
                onChange={(e) => setTestQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (testQ.trim() && tests.length < 10) setTests([...tests, testQ.trim().slice(0, 80)]);
                    setTestQ("");
                  }
                }}
              />
            </div>
          </div>
          <div>
            <span className="label">Next visit</span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" aria-pressed={fu === null} className={`btn btn-sm ${fu === null ? "btn-primary" : "btn-secondary"}`} onClick={() => setFu(null)}>
                Not needed
              </button>
              {[
                ["3 days", 3],
                ["5 days", 5],
                ["1 week", 7],
                ["2 weeks", 14],
                ["1 month", 30],
              ].map(([label, d]) => (
                <button key={label} type="button" aria-pressed={fu === addDays(today, d as number)} className={`btn btn-sm ${fu === addDays(today, d as number) ? "btn-primary" : "btn-secondary"}`} onClick={() => setFu(addDays(today, d as number))}>
                  {label}
                </button>
              ))}
              {maxDays > 0 && (
                <button type="button" className={`btn btn-sm ${fu === addDays(today, maxDays) ? "btn-primary" : "btn-secondary"}`} onClick={() => setFu(addDays(today, maxDays))}>
                  After the course
                </button>
              )}
              <input type="date" min={today} aria-label="Follow-up date" className="field min-h-9 w-auto text-[0.875rem]" value={fu ?? ""} onChange={(e) => setFu(e.target.value || null)} />
            </div>
            {fu && <input className="field mt-2 text-[0.875rem]" value={fuNote} onChange={(e) => setFuNote(e.target.value)} maxLength={200} placeholder="Note for the visit, e.g. bring the CBC report" />}
          </div>
        </section>
      </div>

      {/* summary */}
      <aside className="lg:sticky lg:top-20 lg:self-start">
        <div className="panel p-5">
          <h2 className="font-semibold">The patient will see</h2>
          {lines.length === 0 ? (
            <p className="mt-2 text-[0.875rem] text-muted">Add medicines to see the schedule.</p>
          ) : (
            <ul className="mt-3 space-y-2.5 text-[0.875rem]">
              {lines.map((l) => (
                <li key={l.key} className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{l.name}</span>
                    <span className="block text-[0.75rem] text-muted">
                      {l.dose} · {FOOD_LABEL[l.food].toLowerCase()} · {l.days ? `${l.days} days` : "ongoing"}
                    </span>
                  </span>
                  <span className="font-mono text-[0.8125rem]">{l.morning + l.afternoon + l.night ? pattern(l) : "SOS"}</span>
                </li>
              ))}
            </ul>
          )}
          {fu && <p className="mt-4 border-t border-line pt-3 text-[0.875rem]">Next visit: <span className="font-semibold">{dateDay(fu)}</span></p>}
          {error && (
            <p role="alert" className="mt-4 rounded-lg bg-neg-soft px-3 py-2 text-[0.8125rem] font-medium text-neg">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary btn-lg mt-5 w-full" disabled={pending || !patient || lines.length === 0}>
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden />} Sign and issue
          </button>
          <p className="mt-2 text-center text-[0.6875rem] text-muted">Issued prescriptions cannot be edited. Issue a new one to change.</p>
        </div>
      </aside>
    </form>
  );
}
