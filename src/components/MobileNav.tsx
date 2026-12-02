"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Pill, ScanLine, IdCard } from "lucide-react";

const ICONS = { home: House, meds: Pill, scan: ScanLine, card: IdCard };
export type NavItem = { href: string; label: string; icon: keyof typeof ICONS };

/** Bottom tab bar for the patient app. The scan tab is the raised primary action, like the pay button in a UPI app. */
export function MobileNav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="no-print sticky bottom-0 z-40 mt-auto border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
      <ul className="flex">
        {items.map(({ href, label, icon }) => {
          const Icon = ICONS[icon];
          const root = href.split("/").length <= 2;
          const active = root ? path === href : path.startsWith(href);
          if (icon === "scan") {
            return (
              <li key={href} className="flex flex-1 justify-center">
                <Link href={href} aria-current={active ? "page" : undefined} className="-mt-5 flex flex-col items-center gap-1 text-[0.6875rem] font-semibold text-ink">
                  <span className="grid size-14 place-items-center rounded-2xl bg-ink text-white shadow-[var(--shadow-md)] ring-4 ring-canvas transition-transform active:scale-95">
                    <Icon className="size-6" strokeWidth={2} aria-hidden />
                  </span>
                  {label}
                </Link>
              </li>
            );
          }
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium transition-colors ${active ? "text-ink" : "text-muted hover:text-ink-2"}`}
              >
                <span className={`grid h-7 w-14 place-items-center rounded-full transition-colors ${active ? "bg-ink/[0.07]" : ""}`}>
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
