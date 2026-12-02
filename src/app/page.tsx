import { redirect } from "next/navigation";
import { getProfile, HOME } from "@/lib/auth";

export default async function Root() {
  const p = await getProfile();
  redirect(p ? HOME[p.role] : "/login");
}
