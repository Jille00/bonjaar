import type { ReactNode } from "react";
import { euro, percent, shortDate, wholeEuro } from "@/lib/wrapped/format";
import type { WrappedStats } from "@/lib/wrapped/types";
import type { GroceryKind } from "./groceries";
import { ShareCard } from "./share-card";

export type Slide = { id: string; label: string; grocery: GroceryKind; color: string; content: ReactNode };

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);
const times = (n: number) => `${n.toLocaleString("nl-NL")} keer`;

/** One figure across the screen. Short figures get the widest cut of the typeface. */
function Figure({ children }: { children: string }) {
  const length = children.length;
  return (
    <span
      className="sign block whitespace-nowrap"
      style={{
        fontStretch: length <= 3 ? "150%" : length <= 5 ? "125%" : "90%",
        fontSize: `clamp(4rem, min(${length <= 3 ? 30 : length <= 5 ? 22 : 19}vw, 34dvh), 17rem)`,
      }}
    >
      {children}
    </span>
  );
}

const Headline = ({ children }: { children: ReactNode }) => (
  <h2 className="sign text-[clamp(2.4rem,min(8vw,10dvh),6rem)]">{children}</h2>
);

const Note = ({ children }: { children: ReactNode }) => (
  <p className="max-w-xl text-[clamp(1.1rem,2.2vw,1.5rem)] leading-snug font-medium">{children}</p>
);

function HourChart({ hours }: { hours: number[] }) {
  const from = 7;
  const shown = hours.slice(from, 23);
  const max = Math.max(...shown, 1);
  return (
    <div className="max-w-3xl" role="img" aria-label="Aantal bezoeken per uur van de dag">
      <div className="flex h-[min(26dvh,14rem)] items-end gap-1">
        {shown.map((count, i) => (
          <div
            key={i}
            className={`flex-1 ${count === max ? "bg-vla" : "bg-kauwgom/45"}`}
            style={{ height: `max(3px, ${(count / max) * 100}%)` }}
          />
        ))}
      </div>
      <div className="mt-2 flex gap-1 text-sm tabular-nums" aria-hidden="true">
        {shown.map((_, i) => (
          <span key={i} className="flex-1 text-center">
            {i % 3 === 0 ? from + i : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

function TopProducts({ products }: { products: WrappedStats["topProducts"] }) {
  const colors = ["bg-mandarijn", "bg-vla", "bg-kauwgom", "bg-melk", "bg-melk/60"];
  return (
    <ol className="flex max-w-4xl flex-col gap-2">
      {products.map((product, i) => (
        <li key={product.name} className="flex h-[min(6.5dvh,4rem)] items-center gap-3">
          <div className="relative h-full flex-1">
            <div
              className={`h-full rounded-sm ${colors[i]}`}
              style={{ width: `${(product.quantity / products[0].quantity) * 100}%` }}
            />
            <span className="absolute inset-0 flex items-center px-4 text-[clamp(1rem,2.4vw,1.5rem)] leading-tight font-bold">
              {product.name}
            </span>
          </div>
          <span className="sign w-16 text-right text-2xl tabular-nums sm:w-20 sm:text-3xl">
            {product.quantity}
            <span className="font-sans text-[0.8em]">×</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function Shelf({ categories }: { categories: WrappedStats["categories"] }) {
  const colors = ["bg-spinazie text-melk", "bg-vla", "bg-radijs text-melk", "bg-melk", "bg-kauwgom"];
  return (
    <ul className="flex h-[min(42dvh,26rem)] max-w-4xl flex-col">
      {categories.map((category, i) => (
        <li
          key={category.name}
          className={`flex min-h-9 items-center justify-between gap-4 px-4 font-bold ${colors[i]}`}
          style={{ flexGrow: category.share, flexBasis: 0 }}
        >
          <span className="text-[clamp(1rem,2.4vw,1.5rem)] leading-tight">{category.name}</span>
          <span className="sign text-2xl sm:text-3xl">{percent(category.share)}</span>
        </li>
      ))}
    </ul>
  );
}

function ReceiptPaper({ stats }: { stats: WrappedStats }) {
  const lines = [
    ["Aantal bonnen", stats.visits.toLocaleString("nl-NL")],
    ["Gemiddelde bon", euro(stats.averageReceipt)],
    [`Grootste bon, ${shortDate(stats.biggestReceipt.date)}`, euro(stats.biggestReceipt.total)],
  ];
  return (
    <dl className="receipt-paper w-full max-w-md bg-melk px-6 pt-6 text-lg text-aubergine">
      {lines.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-6 py-1.5">
          <dt>{label}</dt>
          <dd className="font-bold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function buildSlides(stats: WrappedStats): Slide[] {
  const days = stats.daysBetweenVisits.toLocaleString("nl-NL", { maximumFractionDigits: 1 });
  const others = stats.uniqueProducts - stats.topProducts.length;
  const change = stats.visitsChange;

  const slides: (Slide | false)[] = [
    {
      id: "visits",
      label: "Bezoeken",
      grocery: "milk",
      color: "bg-radijs text-melk",
      content: (
        <>
          <h2>
            <Figure>{stats.visits.toLocaleString("nl-NL")}</Figure>
            <span className="sign mt-3 block text-[clamp(1.8rem,5vw,3.5rem)]">
              keer stond je aan de kassa
            </span>
          </h2>
          <Note>
            Gemiddeld elke {days} dagen. In {stats.busiestMonth.name} kwam je het vaakst:{" "}
            {times(stats.busiestMonth.visits)}.
            {change !== null &&
              change !== 0 &&
              ` Je ging ${times(Math.abs(change))} ${change > 0 ? "vaker" : "minder"} dan in dezelfde periode van ${stats.year - 1}.`}
          </Note>
        </>
      ),
    },
    {
      id: "moment",
      label: "Je vaste moment",
      grocery: "bread",
      color: "bg-aubergine text-melk",
      content: (
        <>
          <Headline>
            {capital(stats.topWeekday)} is je dag, {`${stats.topHour}\u00a0uur`} je tijd
          </Headline>
          <HourChart hours={stats.hours} />
        </>
      ),
    },
    stats.topProducts.length >= 3 && {
      id: "products",
      label: "Meest gekocht",
      grocery: "carrot",
      color: "bg-sla text-aubergine",
      content: (
        <>
          <Headline>Dit lag het vaakst op je band</Headline>
          <TopProducts products={stats.topProducts} />
          {others > 0 && <Note>En nog {others.toLocaleString("nl-NL")} andere producten.</Note>}
        </>
      ),
    },
    stats.categories.length >= 3 && {
      id: "categories",
      label: "Je schappen",
      grocery: "can",
      color: "bg-mandarijn text-aubergine",
      content: (
        <>
          <Headline>Hier ging het meeste geld heen</Headline>
          <Shelf categories={stats.categories} />
        </>
      ),
    },
    {
      id: "spent",
      label: "Uitgegeven",
      grocery: "bottle",
      color: "bg-spinazie text-melk",
      content: (
        <>
          <h2>
            <span className="sign block text-[clamp(1.8rem,5vw,3.5rem)]">Je hele jaar kostte</span>
            <Figure>{wholeEuro(stats.spent)}</Figure>
          </h2>
          <ReceiptPaper stats={stats} />
        </>
      ),
    },
    stats.saved > 0 && {
      id: "saved",
      label: "Bespaard",
      grocery: "box",
      color: "bg-kauwgom text-aubergine",
      content: (
        <>
          <h2>
            <Figure>{wholeEuro(stats.saved)}</Figure>
            <span className="sign mt-3 block text-[clamp(1.8rem,5vw,3.5rem)]">
              hield je in je zak
            </span>
          </h2>
          <Note>Dat is {percent(stats.savedShare)} korting op alles wat je kocht.</Note>
        </>
      ),
    },
    {
      id: "persona",
      label: "Jouw type",
      grocery: "cheese",
      color: "bg-bosbes text-melk",
      content: (
        <>
          <h2 className="sign sign-narrow text-[clamp(3.4rem,min(15vw,26dvh),13rem)]">{stats.persona.name}</h2>
          <Note>{stats.persona.reason}</Note>
        </>
      ),
    },
    {
      id: "share",
      label: "Delen",
      grocery: "divider",
      color: "bg-vla text-aubergine",
      content: <ShareCard stats={stats} />,
    },
  ];
  return slides.filter((slide) => slide !== false);
}
