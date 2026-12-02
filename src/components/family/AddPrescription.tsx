"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, Check, ClipboardType, FileText, Loader2, Lock, ScanText } from "lucide-react";
import { flagPrescription, previewPrescription, savePrescription, transcribePhoto } from "@/app/actions/medicines";
import type { Preview } from "@/lib/rx/preview";
import { compressImage } from "@/lib/image";
import { clock } from "@/lib/format";
import { DecodedLine } from "@/components/rx/DecodedLine";

const SAMPLES = [
  { label: "Sample: diabetes + BP", text: "Tab Metformin 500 1-0-1 A/F x30d\nTab Amlodipine 5 1-0-0 x30d\nTab Atorvastatin 10 0-0-1 x30d" },
  { label: "Same, with a Dx line", text: "Dx: T2DM, HTN\nTab Metformin 500 1-0-1 A/F x30d\nTab Amlodipine 5 1-0-0 x30d\nTab Atorvastatin 10 0-0-1 x30d" },
  { label: "Sample with an unclear line", text: "Tab Amlodipine 5 1-0-0 x30d\nTab Gl[?]ide 1-0-0 B/F x30d" },
];

const toDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });

type Done = { rxId: string; times: string[]; scheduled: number; review: number; sensitive: boolean };

/** Scan / upload / type a prescription → review the decoding next to the original → set reminders. */
export function AddPrescription({ memberId, memberName }: { memberId: string; memberName: string }) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"photo" | "type">("photo");
  const [text, setText] = useState("");
  const [image, setImage] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  function reset() {
    setText("");
    setImage(null);
    setPreview(null);
    setDone(null);
    setError(null);
  }

  const read = (t: string) =>
    start(async () => {
      setError(null);
      const r = await previewPrescription(t);
      if (r.ok) setPreview(r.data);
      else setError(r.error);
    });

  async function onPhoto(f: File | undefined) {
    if (!f) return;
    setError(null);
    setPreview(null);
    try {
      const url = await toDataUrl(await compressImage(f, 1600, 0.82));
      setImage(url);
      start(async () => {
        const r = await transcribePhoto(url);
        if (!r.ok) return setError(r.error);
        setText(r.data.text);
        const p = await previewPrescription(r.data.text);
        if (p.ok) setPreview(p.data);
        else setError(p.error);
      });
    } catch {
      setError("Couldn’t open that image. Try a JPEG or PNG photo.");
    }
  }

  // ---------------------------------------------------------------- confirmation
  if (done) {
    return (
      <section className="panel p-5 text-center" aria-live="polite">
        <span className="settle-ring mx-auto grid size-16 place-items-center rounded-full bg-rx text-white">
          <Check className="size-8" strokeWidth={3} aria-hidden />
        </span>
        <h2 className="mt-3 text-[1.375rem] font-semibold">{done.scheduled > 0 ? "Reminders set ✓" : "Saved ✓"}</h2>
        {done.times.length > 0 && (
          <p className="mt-1 text-[1.0625rem]">
            {memberName}: {done.times.map(clock).join(", ")}
          </p>
        )}
        <p className="mt-2 text-ink-2">
          {done.scheduled} medicine{done.scheduled === 1 ? "" : "s"} added to the daily list.
          {done.review > 0 && ` ${done.review} line${done.review === 1 ? "" : "s"} could not be read: ask your pharmacist or VHN.`}
        </p>
        {done.sensitive && (
          <p className="mt-2 flex items-start justify-center gap-2 text-[0.9375rem] text-muted">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden /> Some of this prescription is private. It is not shown on the family screens; your health worker can see it.
          </p>
        )}
        <div className="mt-4 grid gap-2">
          {!done.sensitive && (
            <a href={`/b/medicines/${done.rxId}/ics`} className="btn btn-secondary">
              Add reminders to phone calendar
            </a>
          )}
          <button type="button" className="btn btn-primary" onClick={() => (reset(), router.refresh())}>
            Done
          </button>
        </div>
      </section>
    );
  }

  // ---------------------------------------------------------------- review
  if (preview) {
    return (
      <section className="space-y-4" aria-labelledby="review-h">
        <h2 id="review-h" className="text-[1.25rem] font-semibold">
          Check before saving
        </h2>
        <details className="panel p-4" open>
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
            <FileText className="size-5" aria-hidden /> What was written
          </summary>
          {image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="The prescription photo" className="mt-3 max-h-72 w-full rounded-xl object-contain bg-sunken" />
          )}
          <pre className="mt-3 whitespace-pre-wrap rounded-xl bg-sunken p-3 font-mono text-[0.9375rem] leading-relaxed">{text}</pre>
        </details>

        {preview.diagnosis && (preview.diagnosis.labels.length > 0 || preview.diagnosis.pregnancy) && (
          <p className="panel p-4 text-[1.0625rem]">
            <span className="font-semibold">Doctor&rsquo;s note:</span> {[...preview.diagnosis.labels, preview.diagnosis.pregnancy].filter(Boolean).join(", ")}
            <span className="block font-mono text-[0.8125rem] text-muted">{preview.diagnosis.raw}</span>
          </p>
        )}
        {preview.medicinesFor.length > 0 && (
          <p className="panel p-4 text-[1.0625rem]">
            <span className="font-semibold">Your medicines are for:</span> {preview.medicinesFor.join(", ")}
          </p>
        )}

        <ul className="space-y-3">
          {preview.lines.map((l, i) => (
            <li key={i}>
              <DecodedLine l={{ ...l, needsReview: l.status !== "matched" }} />
            </li>
          ))}
        </ul>
        {preview.otherLines.length > 0 && (
          <div className="panel p-4">
            <p className="font-semibold">Other notes on the prescription</p>
            <p className="text-[0.875rem] text-muted">Shown as written. Ask your doctor or VHN if anything is unclear.</p>
            <ul className="mt-2 space-y-1 font-mono text-[0.9375rem]">
              {preview.otherLines.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </div>
        )}
        {preview.hasSensitive && (
          <p className="flex items-start gap-2 rounded-xl bg-sunken p-3 text-[0.9375rem] text-ink-2">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden /> After saving, this prescription is kept private: not shown on the family screens, only to your health worker.
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-neg-soft px-4 py-3 font-medium text-neg">
            {error}
          </p>
        )}
        <div className="grid gap-2">
          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled={busy}
            onClick={() =>
              start(async () => {
                setError(null);
                const r = await savePrescription({ memberId, text, source: image ? "photo" : "typed" });
                if (r.ok) setDone(r.data);
                else setError(r.error);
              })
            }
          >
            {busy && <Loader2 className="size-5 animate-spin" aria-hidden />}
            {preview.lines.some((l) => l.status === "matched") ? `Set reminders for ${memberName}` : `Save for ${memberName}`}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setPreview(null)} disabled={busy}>
            Change the text
          </button>
        </div>
        <p className="text-[0.875rem] text-muted">
          If something looks wrong after saving, tap <span className="font-semibold">Something looks wrong?</span> on the saved prescription and your health worker will check it.
        </p>
      </section>
    );
  }

  // ---------------------------------------------------------------- input
  return (
    <section className="space-y-3" aria-labelledby="add-h">
      <h2 id="add-h" className="text-[1.25rem] font-semibold">
        Add a prescription for {memberName}
      </h2>
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-sunken p-1 shadow-[inset_0_0_0_1px_var(--color-line)]" role="tablist">
        {(
          [
            ["photo", "Photo", Camera],
            ["type", "Type it", ClipboardType],
          ] as const
        ).map(([m, label, Icon]) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`flex min-h-14 items-center justify-center gap-2 rounded-xl font-semibold ${mode === m ? "bg-surface shadow-[0_0_0_1px_var(--color-line),var(--shadow-sm)]" : "text-muted"}`}
          >
            <Icon className="size-5" aria-hidden /> {label}
          </button>
        ))}
      </div>

      {mode === "photo" ? (
        <>
          <input ref={file} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => onPhoto(e.target.files?.[0])} />
          <button type="button" onClick={() => file.current?.click()} disabled={busy} className="panel flex w-full flex-col items-center gap-2 border-2 border-dashed border-line-strong p-6 text-center hover:bg-sunken">
            <span className="grid size-14 place-items-center rounded-full bg-ink text-white">
              {busy ? <Loader2 className="size-6 animate-spin" aria-hidden /> : <ScanText className="size-6" aria-hidden />}
            </span>
            <span className="font-semibold">{busy ? "Reading the prescription…" : "Take or upload a photo"}</span>
            <span className="text-[0.875rem] text-muted">Lay the slip flat, in good light, with all of it in view.</span>
          </button>
        </>
      ) : (
        <div className="space-y-2">
          <label htmlFor="rx-text" className="label">
            One medicine per line, as written
          </label>
          <textarea id="rx-text" className="field min-h-40 font-mono text-[1rem]" value={text} onChange={(e) => setText(e.target.value)} placeholder={"Tab Metformin 500 1-0-1 A/F x30d"} />
          <div className="flex flex-wrap gap-2">
            {SAMPLES.map((s) => (
              <button key={s.label} type="button" className="btn btn-secondary btn-sm min-h-11" onClick={() => setText(s.text)}>
                {s.label}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-primary btn-lg w-full" disabled={busy || text.trim().length < 3} onClick={() => read(text)}>
            {busy && <Loader2 className="size-5 animate-spin" aria-hidden />} Read prescription
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-neg-soft px-4 py-3 font-medium text-neg">
          {error}
        </p>
      )}
    </section>
  );
}

/** Button on a saved prescription: sends it to the family's health worker to check. */
export function FlagButton({ rxId }: { rxId: string }) {
  const [state, setState] = useState<"idle" | "asking" | "sent">("idle");
  const [note, setNote] = useState("");
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (state === "sent") return <p className="font-medium text-pos">Sent to your health worker ✓ They will check it.</p>;
  if (state === "idle")
    return (
      <button type="button" className="btn btn-ghost w-full text-warn" onClick={() => setState("asking")}>
        Something looks wrong?
      </button>
    );
  return (
    <div className="space-y-2">
      <label className="label" htmlFor={`flag-${rxId}`}>
        What looks wrong? (optional)
      </label>
      <textarea id={`flag-${rxId}`} className="field min-h-20" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      {error && <p className="text-neg">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-secondary" onClick={() => setState("idle")}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={() =>
            start(async () => {
              const r = await flagPrescription(rxId, note);
              if (r.ok) setState("sent");
              else setError(r.error);
            })
          }
        >
          Send to my VHN
        </button>
      </div>
    </div>
  );
}
