import { AlertTriangle, BadgeIndianRupee, ShieldQuestion } from "lucide-react";
import { BeingChecked } from "@/components/DataStatus";
import { Pictogram } from "./Pictogram";
import { NEEDS_REVIEW_TEXT } from "@/lib/rx/decode";
import { dateDay } from "@/lib/format";

export type LineView = {
  raw: string;
  needsReview: boolean;
  reasons?: string[];
  generic: string | null;
  strength: string | null;
  form: string | null;
  dose: string;
  use: string | null;
  morning: number;
  noon: number;
  night: number;
  sos: boolean;
  food: "before" | "after" | "with" | "empty" | "any";
  days: number | null;
  freeAtGovt: boolean | null;
  pharmacistChecked: boolean;
  dataStatus: "verified" | "needs_verification";
  daysLeft?: number | null;
  runsOutOn?: string | null;
};

/**
 * One prescription line in plain English, always next to what was written
 * (PRD guardrail 3). A line that could not be decoded shows only the raw text
 * and "Ask your pharmacist or VHN" (guardrail 2).
 */
export function DecodedLine({ l }: { l: LineView }) {
  if (l.needsReview) {
    return (
      <article className="rounded-[var(--radius-panel)] bg-warn-soft p-4 shadow-[0_0_0_1px_#f3d9a8]">
        <p className="flex items-center gap-2 font-semibold text-warn">
          <AlertTriangle className="size-5 shrink-0" aria-hidden /> {NEEDS_REVIEW_TEXT}
        </p>
        <p className="mt-2 rounded-lg bg-surface px-3 py-2 font-mono text-[0.9375rem]">{l.raw}</p>
        {l.reasons && l.reasons.length > 0 && <p className="mt-2 text-[0.875rem] text-warn">Why: {l.reasons.join("; ")}.</p>}
        <p className="mt-1 text-[0.875rem] text-ink-2">No reminder is set for this line.</p>
      </article>
    );
  }
  const unit = l.form === "capsule" ? "capsule" : l.form === "tablet" ? "tablet" : "dose";
  return (
    <article className="panel p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-[1.125rem] font-semibold leading-snug">
            {l.generic} <span className="font-medium text-muted">{l.strength}</span>
          </h3>
          {l.use && <p className="text-ink-2">{l.use}</p>}
        </div>
        {l.freeAtGovt && (
          <span className="badge badge-pos shrink-0">
            <BadgeIndianRupee className="size-3.5" aria-hidden /> Free at govt
          </span>
        )}
      </div>
      <div className="mt-3">
        <Pictogram morning={l.morning} noon={l.noon} night={l.night} sos={l.sos} food={l.food} unit={unit} />
      </div>
      <p className="mt-3 text-[0.9375rem]">
        <span className="font-medium">{l.dose}</span>
        {l.days ? ` · for ${l.days} days` : " · how long is not written: ask your pharmacist"}
        {l.daysLeft != null && l.daysLeft > 0 && ` · ${l.daysLeft} day${l.daysLeft === 1 ? "" : "s"} left`}
      </p>
      {l.runsOutOn && <p className="text-[0.9375rem] text-ink-2">Runs out on {dateDay(l.runsOutOn)}</p>}
      <p className="mt-2 border-t border-line pt-2 text-[0.8125rem] text-muted">
        Written as: <span className="font-mono text-ink-2">{l.raw}</span>
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {!l.pharmacistChecked && (
          <span className="badge badge-neutral">
            <ShieldQuestion className="size-3.5" aria-hidden /> Not yet checked by a pharmacist
          </span>
        )}
        {l.freeAtGovt && <BeingChecked status={l.dataStatus} />}
      </div>
    </article>
  );
}
