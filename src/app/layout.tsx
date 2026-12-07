import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";

import { Providers } from "@/components/providers";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/** Display face for headlines only — one weight, both styles. */
const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://mietcheck-map.vercel.app";

export const metadata: Metadata = {
  title: {
    default: "MietCheck Map — Ist deine Miete fair?",
    template: "%s · MietCheck Map",
  },
  description:
    "Interaktive Mietkarte und Fairness-Check für Berlin und Regensburg: Mietspiegel 2026, Angebotsmieten seit 2012 und adressgenaue Lage — ausschließlich aus offiziellen Quellen.",
  metadataBase: new URL(SITE_URL),
  applicationName: "MietCheck Map",
  openGraph: {
    title: "MietCheck Map",
    description:
      "Berlins Angebotsmieten haben sich seit 2012 mehr als verdoppelt. Prüfe deine Miete gegen Mietspiegel und Markt — nur offizielle Quellen.",
    locale: "de_DE",
    type: "website",
    siteName: "MietCheck Map",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#faf8f3" },
    { media: "(prefers-color-scheme: dark)", color: "#121520" },
  ],
};

/**
 * Applies the theme before first paint.
 *
 * globals.css defines the palette behind a `.dark` class, so the class has
 * to be on <html> by the time the first frame renders — doing it in an
 * effect would show a white flash to dark-mode users on every navigation.
 * Kept tiny and dependency-free; it runs synchronously in <head>.
 */
const themeScript = `(function(){try{var s=localStorage.getItem("theme");var d=s?s==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="de"
      className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {/* Sections wait transparent for their scroll reveal. Without
            JavaScript nothing would ever reveal them. */}
        <noscript>
          <style>{`[style*="opacity:0"]{opacity:1!important;transform:none!important}`}</style>
        </noscript>
      </head>
      <body className="min-h-screen bg-background font-sans text-foreground">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-foreground focus:px-4 focus:py-2 focus:text-sm focus:text-background"
        >
          Zum Inhalt springen
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
