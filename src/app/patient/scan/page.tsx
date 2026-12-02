import { ScanFlow } from "./ScanFlow";

export const metadata = { title: "Scan a prescription" };

export default function ScanPage() {
  return (
    <div>
      <h1 className="text-[1.5rem] font-semibold tracking-[-0.03em]">Scan a prescription</h1>
      <p className="mt-1 text-[0.9375rem] text-muted">Every medicine, when to take it and until when, on your phone in one scan.</p>
      <div className="mt-5">
        <ScanFlow />
      </div>
    </div>
  );
}
