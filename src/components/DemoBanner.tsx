import Link from "next/link";

/** Every page states plainly that this is a prototype running on demo data. */
export function DemoBanner() {
  return (
    <div role="note" className="no-print flex h-8 items-center justify-center gap-3 bg-ink px-4 text-[0.8125rem] text-white/80">
      <span className="inline-flex items-center gap-2">
        <span className="size-1.5 rounded-full bg-amber-400" aria-hidden />
        Prototype with demo data. Not medical advice.
      </span>
      <span className="text-white/30" aria-hidden>
        /
      </span>
      <Link href="/about" className="font-medium text-white underline-offset-4 hover:underline">
        What&rsquo;s real
      </Link>
    </div>
  );
}
