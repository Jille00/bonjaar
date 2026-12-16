import type { Metadata } from "next";
import Link from "next/link";
import { PricePage } from "@/components/price-page";

export const metadata: Metadata = {
  title: "Prijzen | Bonjaar",
  description: "Welke boodschappen werden duurder, en welke goedkoper?",
};

export default function PricesPage() {
  return (
    <main className="min-h-dvh bg-radijs px-[6vw] pt-5 pb-24 text-melk">
      <Link href="/" className="sign text-2xl">
        Bonjaar
      </Link>
      <h1 className="mt-14 text-2xl font-bold">Wat werd duurder, wat goedkoper?</h1>
      <PricePage />
      <p className="mt-12 flex flex-wrap gap-6 text-lg font-bold">
        <Link href="/#maken" className="underline underline-offset-4">Maak je jaar</Link>
        <Link href="/privacy" className="underline underline-offset-4">Privacy</Link>
      </p>
    </main>
  );
}
