"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type DeskNavItem = { href: string; label: string };

export function DeskNav({ items }: { items: DeskNavItem[] }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1">
      {items.map((i) => {
        const active = i.href.split("/").length <= 2 ? path === i.href : path.startsWith(i.href);
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-lg px-3 py-1.5 text-[0.875rem] font-medium transition-colors ${active ? "bg-ink/[0.06] text-ink" : "text-muted hover:text-ink"}`}
          >
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
