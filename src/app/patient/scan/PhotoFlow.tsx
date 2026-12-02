"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Camera, Loader2, Plus, Sparkles, Trash2 } from "lucide-react";
import { readPrescriptionPhoto, saveScannedPrescription } from "@/app/actions/patient";
import { compressImage } from "@/lib/image";
import type { ExtractedItem, ExtractedRx } from "@/lib/extract";
import { FOOD_LABEL, pattern, type Food } from "@/lib/schedule";

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });

const EMPTY_LINE: ExtractedItem = {
  name: "", strength: null, form: "tablet", dose: "1 tablet", morning: 1, afternoon: 0, night: 0, sos: false, food: "after", days: 5, instructions: null, uncertain: false,
};

/** Photo of a paper prescription → AI reading → the patient checks every line → saved as "read by AI". */
export function PhotoFlow() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [rx, setRx] = useState<ExtractedRx | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reading, startRead] = useTransition();
  const [saving, startSave] = useTransition();

  async function onFile(f: File | undefined) {
    if (!f) return;
    setError(null);
    setRx(null);
    try {
      const small = await compressImage(f, 1600, 0.82);
      const url = await blobToDataUrl(small);
      setPreview(url);
      startRead(async () => {
        const r = await readPrescriptionPhoto(url);
        if (r.ok) setRx(r.data);
        else setError(r.error);
      });
    } catch {
      setError("Couldn’t open that image. Try a JPEG or PNG photo.");
    }
  }

  const setLine = (i: number, patch: Partial<ExtractedItem>) => setRx((r) => r && { ...r, items: r.items.map((l, j) => (j === i ? { ...l, ...patch, uncertain: false } : l)) });

  return (
    <div className="space-y-4">
      <input ref={input} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />

      {!preview && (
        <button type="button" onClick={() => input.current?.click()} className="panel flex w-full flex-col items-center gap-3 border-2 border-dashed border-line-strong p-8 text-center transition-colors hover:bg-sunken">
          <span className="grid size-14 place-items-center rounded-2xl bg-ink text-white">
            <Camera className="size-6" aria-hidden />
          </span>
          <span className="font-semibold">Take a photo of the prescription</span>
          <span className="text-[0.8125rem] text-muted">Printed or handwritten. Lay it flat, in good light, with the whole slip in view.</span>
        </button>
      )}

      {preview && (
        <div className="panel flex items-center gap-3 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Your prescription photo" className="size-16 rounded-lg object-cover" />
          <div className="min-w-0 flex-1">
            {reading ? (
              <p className="flex items-center gap-2 text-[0.875rem] font-medium">
                <Loader2 className="size-4 animate-spin" aria-hidden /> Reading the prescription…
              </p>
            ) : rx ? (
              <p className="flex items-center gap-2 text-[0.875rem] font-medium">
                <Sparkles className="size-4 text-rx" aria-hidden /> Found {rx.items.length} medicine{rx.items.length === 1 ? "" : "s"}
              </p>
            ) : (
              <p className="text-[0.875rem] text-muted">Photo ready</p>
            )}
          </div>
          <button type="button" onClick={() => input.current?.click()} className="btn btn-secondary btn-sm" disabled={reading}>
            Retake
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-neg-soft px-4 py-3 text-[0.875rem] font-medium text-neg">
          {error}
        </p>
      )}

      {rx && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            startSave(async () => {
              const r = await saveScannedPrescription(rx);
              if (r.ok) router.push(`/rx/${r.data.code}?new=1`);
              else setError(r.error);
            });
          }}
        >
          <div className="flex gap-3 rounded-xl bg-warn-soft px-4 py-3 text-[0.8125rem] leading-relaxed text-warn">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>
              <span className="font-semibold">Check every line against the paper.</span> AI can misread handwriting. Lines it was unsure about are marked. Your pharmacist will check the
              original slip.
            </p>
          </div>

          <div className="panel grid grid-cols-2 gap-3 p-4">
            <label className="col-span-2">
              <span className="label">Doctor</span>
              <input className="field" value={rx.doctor_name ?? ""} onChange={(e) => setRx({ ...rx, doctor_name: e.target.value })} placeholder="Dr. …" />
            </label>
            <label>
              <span className="label">Date on slip</span>
              <input type="date" className="field" value={rx.issued_on ?? ""} onChange={(e) => setRx({ ...rx, issued_on: e.target.value || null })} />
            </label>
            <label>
              <span className="label">Next visit</span>
              <input type="date" className="field" value={rx.follow_up_on ?? ""} onChange={(e) => setRx({ ...rx, follow_up_on: e.target.value || null })} />
            </label>
            <label className="col-span-2">
              <span className="label">Diagnosis</span>
              <input className="field" value={rx.diagnosis ?? ""} onChange={(e) => setRx({ ...rx, diagnosis: e.target.value || null })} />
            </label>
          </div>

          <ul className="space-y-3">
            {rx.items.map((l, i) => (
              <li key={i} className={`panel space-y-3 p-4 ${l.uncertain ? "shadow-[0_0_0_1.5px_var(--color-warn),var(--shadow-sm)]" : ""}`}>
                <div className="flex items-start gap-2">
                  <div className="grid flex-1 grid-cols-[1fr_6.5rem] gap-2">
                    <input aria-label="Medicine" className="field font-medium" value={l.name} onChange={(e) => setLine(i, { name: e.target.value })} />
                    <input aria-label="Strength" className="field" value={l.strength ?? ""} placeholder="mg" onChange={(e) => setLine(i, { strength: e.target.value || null })} />
                  </div>
                  <button type="button" aria-label="Remove line" className="btn btn-ghost size-11 px-0" onClick={() => setRx({ ...rx, items: rx.items.filter((_, j) => j !== i) })}>
                    <Trash2 className="size-4" aria-hidden />
                  </button>
                </div>
                {l.uncertain && <p className="text-[0.75rem] font-semibold text-warn">Hard to read: please check this line</p>}
                <div className="flex flex-wrap items-center gap-2">
                  {(["morning", "afternoon", "night"] as const).map((s) => (
                    <label key={s} className="flex items-center gap-1.5 text-[0.8125rem] text-muted">
                      {s[0].toUpperCase() + s.slice(1)}
                      <input
                        type="number"
                        min={0}
                        max={4}
                        step={0.5}
                        value={l[s]}
                        onChange={(e) => setLine(i, { [s]: Math.max(0, Math.min(4, Number(e.target.value) || 0)) })}
                        className="field num min-h-9 w-14 px-2 text-center"
                      />
                    </label>
                  ))}
                  <span className="badge badge-neutral font-mono">{pattern(l)}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input aria-label="Dose per time" className="field min-h-10 text-[0.875rem]" value={l.dose} onChange={(e) => setLine(i, { dose: e.target.value })} />
                  <select aria-label="Food" className="field min-h-10 text-[0.875rem]" value={l.food} onChange={(e) => setLine(i, { food: e.target.value as Food })}>
                    {(Object.keys(FOOD_LABEL) as Food[]).map((f) => (
                      <option key={f} value={f}>
                        {FOOD_LABEL[f]}
                      </option>
                    ))}
                  </select>
                  <label className="relative">
                    <input
                      aria-label="Days"
                      type="number"
                      min={1}
                      max={365}
                      className="field num min-h-10 pr-10 text-[0.875rem]"
                      value={l.days ?? ""}
                      placeholder="Ongoing"
                      onChange={(e) => setLine(i, { days: e.target.value ? Math.max(1, Math.min(365, Number(e.target.value))) : null })}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[0.75rem] text-muted">days</span>
                  </label>
                </div>
                <label className="flex items-center gap-2 text-[0.8125rem]">
                  <input type="checkbox" checked={l.sos} onChange={(e) => setLine(i, { sos: e.target.checked })} className="size-4 accent-[#0c0c10]" />
                  Only when needed (SOS)
                </label>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-secondary w-full" onClick={() => setRx({ ...rx, items: [...rx.items, EMPTY_LINE] })} disabled={rx.items.length >= 15}>
            <Plus className="size-4" aria-hidden /> Add a medicine
          </button>
          <button type="submit" className="btn btn-primary btn-lg w-full" disabled={saving || rx.items.length === 0 || rx.items.some((l) => !l.name.trim())}>
            {saving && <Loader2 className="size-4 animate-spin" aria-hidden />} Save and set my schedule
          </button>
        </form>
      )}
    </div>
  );
}
