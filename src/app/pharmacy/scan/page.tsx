"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { ScanCode } from "@/components/ScanCode";

export default function PharmacyScan() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-[1.75rem] font-semibold tracking-[-0.03em]">Scan a prescription</h1>
      <p className="mb-6 mt-1 text-muted">Scan the QR on the patient&rsquo;s slip or phone to see exactly what was prescribed and what is still to be given.</p>
      <ScanCode busy={pending} hint="Point at the QR on the slip or the patient’s screen." onCode={(code) => start(() => router.push(`/rx/${code}`))} />
    </div>
  );
}
