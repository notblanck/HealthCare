"use client";
import { useState, useTransition } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { deleteFamilyData } from "@/app/actions/family";

/** "Delete my family's data" (DPDP Act 2023): typed confirmation, then everything is erased and the login is removed. */
export function DeleteData({ names }: { names: string[] }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  if (!open)
    return (
      <button type="button" className="btn btn-neg w-full" onClick={() => setOpen(true)}>
        <Trash2 className="size-5" aria-hidden /> Delete my family&rsquo;s data
      </button>
    );
  return (
    <section className="space-y-3 rounded-[var(--radius-panel)] bg-neg-soft p-4" aria-labelledby="del-h">
      <h3 id="del-h" className="font-semibold text-neg">
        Delete everything for {names.join(", ")}?
      </h3>
      <p className="text-ink-2">
        This removes every record: prescriptions, medicines taken, checkups, readings, scheme stages and this login. It cannot be undone. Your health worker will no longer see
        your family in Scripd.
      </p>
      <label className="block">
        <span className="label">Type DELETE to confirm</span>
        <input className="field font-mono" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" autoCapitalize="characters" />
      </label>
      {error && (
        <p role="alert" className="font-medium text-neg">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-secondary" onClick={() => (setOpen(false), setConfirm(""))} disabled={busy}>
          Keep my data
        </button>
        <button
          type="button"
          className="btn btn-neg"
          disabled={busy || confirm.trim() !== "DELETE"}
          onClick={() =>
            start(async () => {
              const r = await deleteFamilyData(confirm);
              if (r && !r.ok) setError(r.error);
            })
          }
        >
          {busy && <Loader2 className="size-5 animate-spin" aria-hidden />} Delete
        </button>
      </div>
    </section>
  );
}
