import Link from "next/link";
import { Logo } from "./Logo";
import { MobileNav, type NavItem } from "./MobileNav";
import { SignOutButton } from "./SignOutButton";

/**
 * Phone-first app frame. On a phone it is the whole screen; on a laptop or
 * projector it sits as a framed device column so the product reads as an app.
 */
export function AppShell({ home, nav, right, children }: { home: string; nav: NavItem[]; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex flex-1 justify-center md:py-8">
      <div className="flex min-h-[calc(100dvh-2rem)] w-full max-w-[28rem] flex-col bg-canvas md:min-h-[52rem] md:overflow-hidden md:rounded-[2rem] md:shadow-[0_0_0_1px_var(--color-line),var(--shadow-lg)]">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-surface/90 px-4 backdrop-blur-md">
          <Link href={home} aria-label="Home">
            <Logo size={26} />
          </Link>
          <span className="ml-auto" />
          {right}
          <SignOutButton />
        </header>
        <main id="main" className="flex-1 px-4 pb-8 pt-5">{children}</main>
        {nav.length > 0 && <MobileNav items={nav} />}
      </div>
    </div>
  );
}

export const BENEFICIARY_NAV: NavItem[] = [
  { href: "/b", label: "Home", icon: "home" },
  { href: "/b/medicines", label: "Medicines", icon: "meds" },
  { href: "/b/schemes", label: "Schemes", icon: "schemes" },
  { href: "/b/checkups", label: "Checkups", icon: "checkups" },
  { href: "/b/family", label: "Family", icon: "family" },
];

export const WORKER_NAV: NavItem[] = [
  { href: "/w", label: "Today", icon: "today" },
  { href: "/w/scan", label: "Scan & update", icon: "scan" },
  { href: "/w/area", label: "My area", icon: "area" },
];

export const PATIENT_NAV: NavItem[] = [
  { href: "/patient", label: "Today", icon: "home" },
  { href: "/patient/scan", label: "Scan", icon: "scan" },
  { href: "/patient/meds", label: "Medicines", icon: "meds" },
  { href: "/patient/card", label: "Health card", icon: "card" },
];
