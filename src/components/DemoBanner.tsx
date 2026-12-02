import Link from "next/link";

/** Every page states plainly that this is a prototype running on demo data. */
export function DemoBanner() {
  return (
    <div role="note" className="no-print flex min-h-8 items-center justify-center gap-2 whitespace-nowrap bg-ink px-3 py-1 text-[0.75rem] text-white/85 sm:gap-3 sm:text-[0.8125rem]">
      <span className="inline-flex items-center gap-2">
        <span className="size-1.5 rounded-full bg-amber-400" aria-hidden />
        Demo data — not medical advice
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
