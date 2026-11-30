import type { Metadata } from "next";
import localFont from "next/font/local";
import React from "react";
import { ChaosMonkeyDrawer } from "@/components/ChaosMonkeyDrawer";
import { ConstellationBackdrop } from "@/components/ConstellationBackdrop";
import { EnvironmentProvider } from "@/components/EnvironmentProvider";
import { QaUtilityBar } from "@/components/QaUtilityBar";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { StudyHubDrawer } from "@/components/StudyHubDrawer";
import "./globals.css";

const playfair = localFont({
  src: [
    {
      path: "./fonts/playfair-display-latin-wght-normal.woff2",
      weight: "400 900",
      style: "normal",
    },
    {
      path: "./fonts/playfair-display-latin-wght-italic.woff2",
      weight: "400 900",
      style: "italic",
    },
  ],
  variable: "--font-serif",
  display: "swap",
});

const inter = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: "./fonts/jetbrains-mono-latin-wght-normal.woff2",
  weight: "100 800",
  style: "normal",
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://greias-fintech-qa.vercel.app"),
  title: {
    default: "GRÉIAS — Simulated Digital Bank for Fintech QA",
    template: "%s | GRÉIAS",
  },
  description:
    "A fully simulated digital bank built for real-world fintech QA practice, API testing, and chaos engineering drills.",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://greias-fintech-qa.vercel.app",
    siteName: "GRÉIAS",
    title: "GRÉIAS — Simulated Digital Bank for Fintech QA",
    description:
      "A fully simulated digital bank built for real-world fintech QA practice, API testing, and chaos engineering drills.",
  },
  twitter: {
    card: "summary_large_image",
    title: "GRÉIAS — Simulated Digital Bank for Fintech QA",
    description:
      "A fully simulated digital bank built for real-world fintech QA practice, API testing, and chaos engineering drills.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${playfair.variable} ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="flex min-h-screen flex-col bg-obsidian-950 font-sans text-ivory antialiased">
        <ConstellationBackdrop />
        <EnvironmentProvider>
          <div className="pointer-events-none sticky top-0 z-30">
            <SiteHeader />
            <QaUtilityBar />
          </div>
          <main className="relative z-10 flex-1">{children}</main>
          <SiteFooter />
          <StudyHubDrawer />
          <ChaosMonkeyDrawer />
        </EnvironmentProvider>
      </body>
    </html>
  );
}