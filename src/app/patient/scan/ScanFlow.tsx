"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileImage, QrCode } from "lucide-react";
import { ScanCode } from "@/components/ScanCode";
import { receivePrescription } from "@/app/actions/patient";
import { PhotoFlow } from "./PhotoFlow";

export function ScanFlow() {
  const router = useRouter();
  const [kind, setKind] = useState<"qr" | "photo">("qr");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div>
      <div className="mb-5 grid grid-cols-2 gap-3">
        {(
          [
            ["qr", "Scripd slip", "QR from your doctor", QrCode],
            ["photo", "Paper prescription", "Photo, read by AI", FileImage],
          ] as const
        ).map(([k, title, sub, Icon]) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            aria-pressed={kind === k}
            className={`panel flex flex-col items-start gap-2 p-3.5 text-left transition-all ${kind === k ? "shadow-[0_0_0_2px_var(--color-ink),var(--shadow-sm)]" : "hover:bg-sunken"}`}
          >
            <Icon className="size-5" aria-hidden />
            <span>
              <span className="block text-[0.875rem] font-semibold">{title}</span>
              <span className="block text-[0.75rem] text-muted">{sub}</span>
            </span>
          </button>
        ))}
      </div>

      {kind === "qr" ? (
        <ScanCode
          busy={pending}
          error={error}
          onCode={(code) => {
            setError(null);
            start(async () => {
              const r = await receivePrescription(code);
              if (!r.ok) {
                setError(r.error === "not your prescription" ? "This prescription belongs to someone else, or the code is wrong." : r.error);
                return;
              }
              router.push(`/rx/${code}${r.data.first ? "?new=1" : ""}`);
            });
          }}
        />
      ) : (
        <PhotoFlow />
      )}
    </div>
  );
}
