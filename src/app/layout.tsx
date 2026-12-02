import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { cookies } from "next/headers";
import { DemoBanner } from "@/components/DemoBanner";
import { TEXT_SIZES, type TextSize } from "@/lib/display";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Scripd — UPI for prescriptions", template: "%s · Scripd" },
  description: "Prototype: scan a doctor's prescription to get every medicine, when to take it, until when, and the next visit. Demo data only.",
  manifest: "/manifest.webmanifest",
  applicationName: "Scripd",
  appleWebApp: { capable: true, title: "Scripd", statusBarStyle: "default" },
  icons: { icon: "/icons/icon.svg" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#0c0c10",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // text size chosen on the Family tab (per phone)
  const size = (await cookies()).get("scripd_text")?.value as TextSize | undefined;
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable} h-full antialiased`} style={size && TEXT_SIZES[size] ? { fontSize: TEXT_SIZES[size] } : undefined}>
      <body className="flex min-h-full flex-col">
        <DemoBanner />
        {children}
      </body>
    </html>
  );
}
