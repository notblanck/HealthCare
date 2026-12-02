import { ShieldQuestion } from "lucide-react";
import { DEMO_BUILD, type Status } from "@/data";
import { dateLong } from "@/lib/format";

/** "Being checked" on any record a person has not yet verified (PRD guardrail 10). */
export function BeingChecked({ status, className = "" }: { status: Status; className?: string }) {
  if (status !== "needs_verification" || !DEMO_BUILD) return null;
  return (
    <span className={`badge badge-warn ${className}`} title="This information has not yet been checked by a health officer or pharmacist">
      <ShieldQuestion className="size-3.5" aria-hidden /> Being checked
    </span>
  );
}

/** "Last checked: <date>" line for scheme and facility cards (PRD §4). */
export function LastChecked({ date, status }: { date: string | null; status: Status }) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-[0.8125rem] text-muted">
      {date ? `Last checked: ${dateLong(date)}` : "Not yet checked against the official source"}
      <BeingChecked status={status} />
    </p>
  );
}
