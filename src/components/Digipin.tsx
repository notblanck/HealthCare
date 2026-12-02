import { MapPin } from "lucide-react";
import { formatDigipin } from "@/lib/format";

/** A DIGIPIN shown the way India Post prints it: 3-3-4 groups, monospaced. */
export function Digipin({ code, size = "md", label = true }: { code: string | null | undefined; size?: "sm" | "md" | "lg"; label?: boolean }) {
  if (!code) return <span className="text-muted">Not set</span>;
  const cls = size === "lg" ? "text-[1.625rem] tracking-[0.06em]" : size === "sm" ? "text-[0.8125rem]" : "text-[0.9375rem] tracking-[0.03em]";
  return (
    <span className="inline-flex items-center gap-1.5">
      {label && size !== "lg" && <MapPin className="size-3.5 shrink-0 text-rx" aria-hidden />}
      <span className={`font-mono font-semibold ${cls}`} aria-label={`DIGIPIN ${code.split("").join(" ")}`}>
        {formatDigipin(code)}
      </span>
    </span>
  );
}
