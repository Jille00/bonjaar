import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PriceReportView } from "@/components/price-report";
import { comparePrices, productHistories } from "@/lib/wrapped/prices";
import { samplePayload } from "@/lib/wrapped/sample";

export const metadata: Metadata = { title: "Voorbeeld van je prijzen | Bonjaar" };

export default function ExamplePricesPage() {
  const { receipts } = samplePayload();
  const report = comparePrices(receipts);
  if (!report) notFound();
  return (
    <main className="min-h-dvh bg-radijs px-[6vw] pt-5 pb-24 text-melk">
      <header className="flex items-center justify-between">
        <Link href="/" className="sign text-2xl">
          Bonjaar
        </Link>
        <Link href="/#maken" className="font-bold underline underline-offset-4">
          Maak die van jou
        </Link>
      </header>
      <p className="mt-14 mb-4 text-lg font-medium">Dit is een voorbeeld met verzonnen boodschappen.</p>
      <PriceReportView
        report={report}
        subject="Je vaste boodschappen"
        label="Jouw mandje"
        products={productHistories(receipts)}
        isOwn
      />
      <p className="mt-12 flex flex-wrap gap-6 text-lg font-bold">
        <Link href="/voorbeeld" className="underline underline-offset-4">Terug naar het voorbeeld</Link>
        <Link href="/prijzen" className="underline underline-offset-4">Bekijk de prijzen van iedereen</Link>
      </p>
    </main>
  );
}
