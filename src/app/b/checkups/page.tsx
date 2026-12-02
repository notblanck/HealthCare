import { Building } from "@/components/Building";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata = { title: "Checkups" };

export default function Checkups() {
  return (
    <div className="space-y-5">
      <h1 className="text-[1.5rem] font-semibold tracking-[-0.03em]">Checkups</h1>
      <Building what="One timeline of checkups, ANC visits and vaccines for the whole family" />
      <div className="space-y-2">
        <ComingSoon module="abha" />
        <ComingSoon module="programme_sync" />
      </div>
    </div>
  );
}
