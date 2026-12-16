import type { Metadata } from "next";
import { Anybody, Hanken_Grotesk } from "next/font/google";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

const anybody = Anybody({
  variable: "--font-anybody",
  subsets: ["latin"],
  axes: ["wdth"],
});

const body = Hanken_Grotesk({
  variable: "--font-body",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Bonjaar: jouw jaar in kassabonnen",
  description:
    "Zie wat je dit jaar het vaakst kocht, wanneer je ging en hoeveel je bespaarde. Je bonnen blijven in je eigen browser.",
  openGraph: { siteName: "Bonjaar", locale: "nl_NL", type: "website" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="nl" className={`${anybody.variable} ${body.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
