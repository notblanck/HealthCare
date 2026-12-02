/** The one authored moment: the prescription lands on the patient's phone. */
export function Settled({ count, doctor }: { count: number; doctor: string }) {
  return (
    <div className="flex flex-col items-center py-4 text-center">
      <div className="relative grid size-20 place-items-center">
        <span className="settle-halo absolute inset-0 rounded-full bg-rx/30" aria-hidden />
        <svg viewBox="0 0 56 56" className="settle-ring relative size-20" aria-hidden>
          <circle cx="28" cy="28" r="28" fill="var(--color-rx)" />
          <path className="settle-tick" d="M17 29 l7 7 l15 -16" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <h1 className="rise mt-4 text-[1.5rem] font-semibold tracking-[-0.03em]">Prescription added</h1>
      <p className="rise rise-2 mt-1 text-[0.9375rem] text-muted">
        {count} medicine{count === 1 ? "" : "s"} from {doctor}. Your schedule for today is ready.
      </p>
    </div>
  );
}
