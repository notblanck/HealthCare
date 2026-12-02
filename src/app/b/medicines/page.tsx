import { Building } from "@/components/Building";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata = { title: "Medicines" };

export default function Medicines() {
  return (
    <div className="space-y-5">
      <h1 className="text-[1.5rem] font-semibold tracking-[-0.03em]">Medicines</h1>
      <Building what="Scan or upload a prescription and see each medicine in plain words" />
      <div className="space-y-2">
        <ComingSoon module="doctor_erx" />
        <ComingSoon module="payments" />
      </div>
    </div>
  );
}
