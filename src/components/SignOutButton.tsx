"use client";
import { LogOut } from "lucide-react";
import { signOut } from "@/app/actions/session";

export function SignOutButton({ label = false }: { label?: boolean }) {
  return (
    <button type="button" onClick={() => signOut()} className="btn btn-ghost btn-sm min-h-9 px-2.5" aria-label="Sign out" title="Sign out">
      <LogOut className="size-[1.125rem]" aria-hidden />
      {label && <span>Sign out</span>}
    </button>
  );
}
