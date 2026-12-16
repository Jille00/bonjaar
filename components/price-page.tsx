"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { loadShared, notYetShared, sharePrices } from "@/lib/prices/client";
import type { SharedPrices } from "@/lib/prices/rules";
import { comparePrices, pricesToShare, productHistories } from "@/lib/wrapped/prices";
import type { Receipt, WrappedPayload } from "@/lib/wrapped/types";
import { useOwnReceipts } from "./own-receipts";
import { pill, PriceReportView } from "./price-report";

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
const Paragraph = ({ children }: { children: React.ReactNode }) => (
  <p className="max-w-2xl text-xl leading-snug font-medium">{children}</p>
);

/** Nothing is sent before people press the button. */
function ShareForm({ receipts }: { receipts: Receipt[] }) {
  const [points, setPoints] = useState(() => notYetShared(pricesToShare(receipts, new Date().toISOString())));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const count = points.length === 1 ? "1 prijs" : `${points.length.toLocaleString("nl-NL")} prijzen`;

  const share = async () => {
    setBusy(true);
    setProblem(undefined);
    await sharePrices(points).catch((error) => setProblem(message(error)));
    // Also after a problem, because the first year may have arrived.
    setPoints(notYetShared(points));
    setBusy(false);
  };

  return (
    <section className="mt-20 max-w-2xl bg-vla p-6 text-aubergine sm:p-8">
      <h3 className="sign text-[clamp(1.8rem,5vw,3.2rem)]">
        {points.length > 0 ? "Meet de inflatie mee" : "Je prijzen tellen mee"}
      </h3>
      {points.length > 0 ? (
        <>
          <p className="mt-4 text-lg leading-snug font-medium">
            Deel wat je producten per maand kostten. We krijgen alleen de productnaam, de categorie, de maand en
            de prijs. Niet je naam, en ook niet wanneer, waar of hoeveel je kocht.
          </p>
          <p className="mt-3 text-lg leading-snug font-medium">
            Elke prijs tellen we los op. We weten dus niet welke van jou zijn en kunnen ze er later niet meer
            uithalen. De lopende maand sturen we niet mee.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void share()}
            className="mt-6 cursor-pointer rounded-full bg-aubergine px-6 py-3 text-lg font-bold text-melk disabled:opacity-60"
          >
            Deel {count}
          </button>
        </>
      ) : (
        <p className="mt-4 text-lg leading-snug font-medium">
          Alles tot en met vorige maand is gedeeld. Het kan een dag duren voor je het bij
          Iedereen terugziet.
        </p>
      )}
      {problem && <p role="alert" className="mt-4 text-lg font-bold">{problem}</p>}
    </section>
  );
}

function OwnPrices({ payload }: { payload: WrappedPayload }) {
  const { year: latest, receipts: current, previousReceipts: previous = [] } = payload;
  const [year, setYear] = useState<number | null>(latest);
  const all = useMemo(() => [...previous, ...current], [previous, current]);
  const receipts = year === null ? all : year === latest ? current : previous;
  const report = useMemo(() => comparePrices(receipts), [receipts]);
  const products = useMemo(() => productHistories(receipts), [receipts]);
  return (
    <>
      {previous.length > 0 && <PeriodPicker label="Twee jaar" years={[latest, latest - 1]} year={year} onPick={setYear} />}
      {report ? (
        <PriceReportView key={year} report={report} subject="Je vaste boodschappen" label="Jouw mandje" products={products} isOwn />
      ) : (
        <Paragraph>
          Je kocht in deze periode te weinig producten vaker om prijzen te vergelijken. We hebben er minstens vijf
          nodig, met drie maanden ertussen.
        </Paragraph>
      )}
      <ShareForm receipts={all} />
    </>
  );
}

function PeriodPicker({ label, years, year, onPick }: {
  label: string;
  years: number[];
  year: number | null;
  onPick: (year: number | null) => void;
}) {
  return (
    <div className="mb-12 flex flex-wrap gap-2" role="group" aria-label="Periode">
      {[null, ...years].map((item) => (
        <button key={item ?? "all"} type="button" aria-pressed={item === year} onClick={() => onPick(item)} className={pill(item === year)}>
          {item ?? label}
        </button>
      ))}
    </div>
  );
}

function EveryonesPrices() {
  const [years, setYears] = useState<number[]>([]);
  // An object, so that picking the same period again tries again.
  const [period, setPeriod] = useState<{ year: number | null }>({ year: null });
  const { year } = period;
  const [data, setData] = useState<SharedPrices>();
  const [problem, setProblem] = useState<string>();

  const pick = (next: number | null) => {
    setPeriod({ year: next });
    setData(undefined);
    setProblem(undefined);
  };

  useEffect(() => {
    let isCurrent = true;
    loadShared(period.year)
      .then((shared) => isCurrent && setData(shared), (error) => isCurrent && setProblem(message(error)))
      .finally(() => {
        const latest = new Date().getFullYear();
        if (isCurrent) setYears([latest, latest - 1, latest - 2]);
      });
    return () => {
      isCurrent = false;
    };
  }, [period]);

  const picker = years.length > 0 && <PeriodPicker label="Alle jaren" years={years} year={year} onPick={pick} />;
  if (problem) return <>{picker}<p role="alert" className="text-xl font-bold">{problem}</p></>;
  if (!data) return <>{picker}<Paragraph>De prijzen worden geladen.</Paragraph></>;
  const people = data.people === 1 ? "1 iemand" : `${data.people.toLocaleString("nl-NL")} mensen`;
  return (
    <>
      {picker}
      {data.report ? (
        <>
          <PriceReportView
            key={year}
            report={data.report}
            subject="Boodschappen"
            label="Ons mandje"
            products={data.report.items}
            isOwn={false}
          />
          <p className="mt-12 max-w-2xl">
            Gemeten door {people} die hun prijzen deelden. Een prijs telt mee als minstens drie mensen hem zagen.
            Wij kunnen de prijzen niet controleren, en dit is niet de officiële inflatie.
          </p>
        </>
      ) : (
        <>
          <h2 className="sign max-w-4xl text-[clamp(2.4rem,8vw,6rem)]">Nog te weinig prijzen</h2>
          <div className="mt-6 flex flex-col gap-4">
            <Paragraph>
              Een prijs telt pas mee als minstens drie mensen hem zagen.{" "}
              {data.people > 0 ? `Tot nu toe deelde${data.people === 1 ? "" : "n"} ${people} hun prijzen.` : "Nog niemand deelde prijzen."}
            </Paragraph>
            <Paragraph>Maak je jaar en deel die van jou. Hoe meer mensen meedoen, hoe beter het beeld.</Paragraph>
          </div>
        </>
      )}
    </>
  );
}

export function PricePage() {
  const receipts = useOwnReceipts();
  const [choice, setChoice] = useState<"mine" | "everyone">();
  const tab = choice ?? (receipts.status === "missing" ? "everyone" : "mine");
  return (
    <>
      <div className="mt-8 mb-12 flex flex-wrap gap-2" role="group" aria-label="Wiens prijzen">
        <button type="button" aria-pressed={tab === "mine"} onClick={() => setChoice("mine")} className={pill(tab === "mine")}>
          Die van jou
        </button>
        <button type="button" aria-pressed={tab === "everyone"} onClick={() => setChoice("everyone")} className={pill(tab === "everyone")}>
          Iedereen
        </button>
      </div>
      {tab === "everyone" && <EveryonesPrices />}
      {tab === "mine" && receipts.status === "ready" && <OwnPrices payload={receipts.payload} />}
      {tab === "mine" && receipts.status === "waiting" && <Paragraph>Je bonnen worden opgehaald.</Paragraph>}
      {tab === "mine" && receipts.status === "invalid" && (
        <Paragraph>Deze bonnen kunnen we niet lezen. Werk je extensie bij en maak je jaar opnieuw.</Paragraph>
      )}
      {tab === "mine" && receipts.status === "missing" && (
        <>
          <Paragraph>
            Er liggen nog geen bonnen klaar. Open ah.nl, log in en klik in de Bonjaar-extensie op ‘Maak mijn jaar’.
          </Paragraph>
          <p className="mt-6 flex flex-wrap gap-6 text-lg font-bold">
            <Link href="/#maken" className="underline underline-offset-4">Zo werkt het</Link>
            <Link href="/voorbeeld/prijzen" className="underline underline-offset-4">Bekijk het voorbeeld</Link>
          </p>
        </>
      )}
    </>
  );
}
