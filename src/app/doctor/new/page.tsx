import { createClient } from "@/lib/supabase/server";
import { NewRxForm, type Formulary } from "./NewRxForm";

export const metadata = { title: "New prescription" };

export default async function NewRxPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("medicines").select("id, generic, strength, form, purpose").order("generic");
  return (
    <div>
      <h1 className="text-[1.75rem] font-semibold tracking-[-0.03em]">New prescription</h1>
      <p className="mt-1 text-muted">Prescribe by generic name. The patient gets the schedule on their phone the moment they scan the slip.</p>
      <div className="mt-6">
        <NewRxForm formulary={(data ?? []) as Formulary[]} />
      </div>
    </div>
  );
}
