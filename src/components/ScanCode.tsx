"use client";
import { useState } from "react";
import { Camera, Keyboard, Loader2 } from "lucide-react";
import { QrScanner } from "./QrScanner";
import { normaliseRxCode, rxCodeFromScan } from "@/lib/rx";

/** Read a prescription code from the slip's QR, or let the user type the 8-character code printed under it. */
export function ScanCode({ onCode, busy, error, hint }: { onCode: (code: string) => void; busy?: boolean; error?: string | null; hint?: string }) {
  const [mode, setMode] = useState<"camera" | "type">("camera");
  const [camError, setCamError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [bad, setBad] = useState<string | null>(null);
  const [scanKey, setScanKey] = useState(0);

  return (
    <div>
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1 shadow-[inset_0_0_0_1px_var(--color-line)]" role="tablist">
        {(
          [
            ["camera", "Scan QR", Camera],
            ["type", "Type code", Keyboard],
          ] as const
        ).map(([m, label, Icon]) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg text-[0.875rem] font-medium transition-all ${
              mode === m ? "bg-surface text-ink shadow-[0_0_0_1px_var(--color-line),var(--shadow-sm)]" : "text-muted hover:text-ink"
            }`}
          >
            <Icon className="size-4" aria-hidden /> {label}
          </button>
        ))}
      </div>

      {mode === "camera" ? (
        camError ? (
          <div className="panel p-5 text-center">
            <p className="font-semibold">Camera not available</p>
            <p className="mt-1 text-[0.875rem] text-muted">{camError}</p>
            <button type="button" onClick={() => setMode("type")} className="btn btn-primary mt-4">
              Type the code instead
            </button>
          </div>
        ) : (
          <div className="relative">
            <QrScanner
              key={scanKey}
              onResult={(text) => {
                const code = rxCodeFromScan(text);
                if (code) onCode(code);
                else {
                  setBad("That QR is not a Scripd prescription.");
                  setTimeout(() => setScanKey((k) => k + 1), 1200);
                }
              }}
              onError={() => setCamError("Allow camera access, or type the 8-character code printed under the QR.")}
            />
            {busy && (
              <div className="absolute inset-0 grid place-items-center rounded-2xl bg-ink/60 text-white">
                <Loader2 className="size-8 animate-spin" aria-label="Opening" />
              </div>
            )}
            <p className="mt-3 text-center text-[0.8125rem] text-muted">{hint ?? "Point at the QR on the prescription slip."}</p>
          </div>
        )
      ) : (
        <form
          className="panel p-4"
          onSubmit={(e) => {
            e.preventDefault();
            const code = normaliseRxCode(typed);
            if (!code) return setBad("Codes are 8 letters and numbers, like ARUN 4FVR.");
            setBad(null);
            onCode(code);
          }}
        >
          <label htmlFor="code" className="label">
            Prescription code
          </label>
          <input
            id="code"
            value={typed}
            onChange={(e) => setTyped(e.target.value.toUpperCase())}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={10}
            placeholder="XXXX XXXX"
            className="field font-mono text-[1.25rem] tracking-[0.2em]"
          />
          <p className="mt-2 text-[0.75rem] text-muted">Printed under the QR on the slip.</p>
          <button type="submit" disabled={busy || typed.replace(/\s/g, "").length < 8} className="btn btn-primary btn-lg mt-4 w-full">
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden />} Open prescription
          </button>
        </form>
      )}
      {(bad || error) && (
        <p role="alert" className="mt-3 rounded-xl bg-neg-soft px-4 py-3 text-[0.875rem] font-medium text-neg">
          {error ?? bad}
        </p>
      )}
    </div>
  );
}
