import { Building } from "@/components/Building";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata = { title: "Schemes" };

export default function Schemes() {
  return (
    <div className="space-y-5">
      <h1 className="text-[1.5rem] font-semibold tracking-[-0.03em]">Schemes</h1>
      <Building what="Schemes your family may be eligible for, and the maternity benefit tracker" />
      <ComingSoon module="cmchis_card" />
    </div>
  );
}
