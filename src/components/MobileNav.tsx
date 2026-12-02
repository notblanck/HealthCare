"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Pill, ScanLine, IdCard, Landmark, CalendarCheck, Users, ListChecks, MapPinned } from "lucide-react";

const ICONS = { home: House, meds: Pill, scan: ScanLine, card: IdCard, schemes: Landmark, checkups: CalendarCheck, family: Users, today: ListChecks, area: MapPinned };
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS };

/**
 * Bottom tab bar for the phone apps. Every icon carries its word (PRD §3.4).
 * A "scan" tab is the raised primary action, like the pay button in a UPI app.
 */
export function MobileNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="no-print sticky bottom-0 z-40 mt-auto border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
      <ul className="flex">
        {items.map(({ href, label, icon }) => {
          const Icon = ICONS[icon];
          const root = href.split("/").length <= 2;
          const active = root ? path === href : path.startsWith(href);
          if (icon === "scan") {
            return (
              <li key={href} className="flex flex-1 justify-center">
                <Link href={href} aria-current={active ? "page" : undefined} className="-mt-5 flex min-w-16 flex-col items-center gap-1 text-[0.75rem] font-semibold text-ink">
                  <span className="grid size-14 place-items-center rounded-2xl bg-ink text-white shadow-[var(--shadow-md)] ring-4 ring-canvas transition-transform active:scale-95">
                    <Icon className="size-6" strokeWidth={2} aria-hidden />
                  </span>
                  {label}
                </Link>
              </li>
            );
          }
          return (
            <li key={href} className="min-w-0 flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[68px] flex-col items-center justify-center gap-1 px-0.5 text-center text-[0.75rem] font-medium leading-tight transition-colors ${active ? "text-ink" : "text-muted hover:text-ink-2"}`}
              >
                <span className={`grid h-7 w-12 place-items-center rounded-full transition-colors ${active ? "bg-ink/[0.08]" : ""}`}>
                  <Icon className="size-[1.25rem]" strokeWidth={active ? 2.25 : 1.75} aria-hidden />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
