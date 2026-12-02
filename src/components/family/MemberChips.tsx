import Link from "next/link";
import type { Member } from "@/lib/members";

/** One phone, many people: switch which family member the screen is about. */
export function MemberChips({ members, selected, base }: { members: Pick<Member, "id" | "name" | "persona">[]; selected: string; base: string }) {
  return (
    <nav aria-label="Family member" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
      {members.map((m) => (
        <Link
          key={m.id}
          href={`${base}?m=${m.id}`}
          aria-current={m.id === selected ? "true" : undefined}
          className={`flex min-h-12 shrink-0 items-center rounded-full px-4 font-semibold transition-colors ${
            m.id === selected ? "bg-ink text-white" : "bg-surface text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line-strong)] hover:bg-sunken"
          }`}
        >
          {m.name}
        </Link>
      ))}
    </nav>
  );
}
