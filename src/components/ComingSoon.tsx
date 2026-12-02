import { Clock3 } from "lucide-react";
import { moduleInfo, isEnabled, type ModuleId } from "@/lib/features";

/**
 * Entry point for a Phase 2 module (PRD §9). Shown, but not usable, until its
 * feature flag is switched on in data/features.json.
 */
export function ComingSoon({ module, compact = false }: { module: ModuleId; compact?: boolean }) {
  if (isEnabled(module)) return null;
  const m = moduleInfo(module);
  return (
    <div
      role="group"
      aria-label={`${m.title}, coming soon`}
      aria-disabled="true"
      className={`flex items-center gap-3 rounded-[var(--radius-panel)] border border-dashed border-line-strong bg-surface/60 ${compact ? "min-h-14 px-3 py-2" : "min-h-16 p-4"}`}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink/[0.05] text-muted">
        <Clock3 className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink-2">{m.title}</span>
        {!compact && <span className="block text-[0.875rem] text-muted">{m.body}</span>}
      </span>
      <span className="badge badge-neutral shrink-0">Coming soon</span>
    </div>
  );
}
