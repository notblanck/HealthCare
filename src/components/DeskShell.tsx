import Link from "next/link";
import { Logo } from "./Logo";
import { SignOutButton } from "./SignOutButton";
import { DeskNav, type DeskNavItem } from "./DeskNav";

/** Counter / consulting-room layout for doctors and pharmacies: wide, with a top bar. */
export function DeskShell({ home, nav, who, place, children }: { home: string; nav: DeskNavItem[]; who: string; place: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="no-print sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 sm:px-6">
          <Link href={home} aria-label="Home">
            <Logo size={26} />
          </Link>
          <DeskNav items={nav} />
          <div className="ml-auto hidden text-right leading-tight sm:block">
            <p className="text-[0.8125rem] font-semibold">{who}</p>
            <p className="text-[0.75rem] text-muted">{place}</p>
          </div>
          <SignOutButton />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
