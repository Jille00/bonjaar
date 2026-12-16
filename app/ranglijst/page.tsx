import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LeaderboardView } from "@/components/leaderboard";

export const metadata: Metadata = {
  title: "Ranglijst | Bonjaar",
  description: "Wie stond het vaakst aan de kassa, en wie pakte de meeste korting?",
};

export default function LeaderboardPage() {
  return (
    <main className="min-h-dvh bg-bosbes px-[6vw] pt-5 pb-24 text-melk">
      <Link href="/" className="sign text-2xl">
        Bonjaar
      </Link>
      <h1 className="sign mt-14 text-[clamp(2.8rem,9vw,7rem)]">Ranglijst</h1>
      <p className="mt-5 max-w-xl text-xl leading-snug font-medium">
        Deelnemers kiezen zelf een naam. Bedragen, winkels en producten staan er niet op.
      </p>
      <Suspense fallback={<p className="mt-8 text-lg">De ranglijst wordt geladen.</p>}>
        <LeaderboardView />
      </Suspense>
      <p className="mt-6 flex flex-wrap gap-6 text-lg font-bold">
        <Link href="/#maken" className="underline underline-offset-4">Maak je jaar en doe mee</Link>
        <Link href="/privacy" className="underline underline-offset-4">Privacy</Link>
      </p>
    </main>
  );
}
