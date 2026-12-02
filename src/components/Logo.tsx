/** Scripd mark: an ink tile with a capsule and three dots for the times of day, and the wordmark. */
export function Logo({ size = 28, wordmark = true, tone = "ink" }: { size?: number; wordmark?: boolean; tone?: "ink" | "light" }) {
  const ink = tone === "ink";
  return (
    <span className="inline-flex items-center gap-2">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="9" fill={ink ? "#0c0c10" : "#ffffff"} />
        <rect x="7" y="13" width="18" height="6" rx="3" fill={ink ? "#ffffff" : "#0c0c10"} />
        <rect x="16" y="13" width="9" height="6" rx="3" fill={ink ? "#2dd4bf" : "#0f766e"} />
        <circle cx="11" cy="9" r="1.6" fill="#f59e0b" />
        <circle cx="16" cy="9" r="1.6" fill="#38bdf8" />
        <circle cx="21" cy="9" r="1.6" fill="#818cf8" />
        <rect x="9" y="22.5" width="14" height="1.6" rx=".8" fill={ink ? "#ffffff" : "#0c0c10"} opacity=".35" />
      </svg>
      {wordmark && <span className={`text-[1.0625rem] font-semibold tracking-[-0.03em] ${ink ? "text-ink" : "text-white"}`}>scripd</span>}
    </span>
  );
}
