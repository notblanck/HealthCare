import { Hammer } from "lucide-react";

/** Honest placeholder for parts of the MVP not built yet in this milestone. */
export function Building({ what }: { what: string }) {
  return (
    <div className="panel flex items-start gap-3 p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink/[0.05] text-muted">
        <Hammer className="size-5" aria-hidden />
      </span>
      <div>
        <p className="font-semibold">{what}</p>
        <p className="mt-0.5 text-[0.875rem] text-muted">This part is being built and arrives in the next update.</p>
      </div>
    </div>
  );
}
