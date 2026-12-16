"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { isWrappedPayload } from "@/lib/wrapped/payload";
import { computeStats } from "@/lib/wrapped/stats";
import type { WrappedStats } from "@/lib/wrapped/types";
import { Story } from "./story";

type State = { status: "waiting" | "missing" | "empty" | "invalid" } | { status: "ready"; stats: WrappedStats };

const MESSAGES = {
  waiting: ["Je bonnen worden opgehaald", "Dit duurt maar even."],
  missing: [
    "Er liggen nog geen bonnen klaar",
    "Open ah.nl, log in en klik in de Bonjaar-extensie op ‘Maak mijn jaar’.",
  ],
  empty: [
    "Geen bonnen gevonden voor dit jaar",
    "Alleen aankopen waarbij je je Bonuskaart scande tellen mee. Kies in de extensie eventueel een ander jaar.",
  ],
  invalid: [
    "Deze bonnen kunnen we niet lezen",
    "Waarschijnlijk is je extensie verouderd. Werk hem bij en maak je jaar opnieuw.",
  ],
} as const;

/** Waits for the extension's bridge script to hand over the receipts. They stay in this tab's memory. */
export function OwnYear() {
  const [state, setState] = useState<State>({ status: "waiting" });

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      if (event.data?.type !== "bonjaar:receipts") return;
      if (!isWrappedPayload(event.data.payload)) return setState({ status: "invalid" });
      const stats = computeStats(event.data.payload);
      setState(stats ? { status: "ready", stats } : { status: "empty" });
    };
    window.addEventListener("message", onMessage);
    window.postMessage({ type: "bonjaar:ready" }, window.location.origin);
    const timeout = setTimeout(
      () => setState((s) => (s.status === "waiting" ? { status: "missing" } : s)),
      2500,
    );
    return () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timeout);
    };
  }, []);

  if (state.status === "ready") return <Story stats={state.stats} />;

  const [title, text] = MESSAGES[state.status];
  return (
    <main className="flex min-h-dvh flex-col justify-center gap-6 px-[6vw] py-16" aria-live="polite">
      <h1 className="sign max-w-5xl text-[clamp(2.6rem,9vw,7rem)]">{title}</h1>
      <p className="max-w-xl text-xl leading-snug font-medium">{text}</p>
      {state.status !== "waiting" && (
        <p className="flex flex-wrap gap-6 text-lg font-bold">
          <Link href="/#maken" className="underline underline-offset-4">Zo werkt het</Link>
          <Link href="/voorbeeld" className="underline underline-offset-4">Bekijk het voorbeeld</Link>
        </p>
      )}
    </main>
  );
}
