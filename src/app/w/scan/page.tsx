import { Building } from "@/components/Building";

export const metadata = { title: "Scan & update" };

export default function Scan() {
  return (
    <div className="space-y-5">
      <h1 className="text-[1.5rem] font-semibold tracking-[-0.03em]">Scan &amp; update</h1>
      <Building what="Scan a family member’s QR, record a visit and readings, and save offline" />
    </div>
  );
}
