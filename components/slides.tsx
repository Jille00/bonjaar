import Link from "next/link";
import type { ReactNode } from "react";
import { euro, percent, priceHeadline, shortDate, wholeEuro } from "@/lib/wrapped/format";
import { MAP_HEIGHT, MAP_OUTLINE, MAP_WIDTH } from "@/lib/wrapped/netherlands";
import type { Pair, PriceChange, WrappedStats, YearComparison } from "@/lib/wrapped/types";
import type { GroceryKind } from "./groceries";
import { JoinSlide } from "./leaderboard";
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
  // Opening hours, or wider for someone who shops outside of them.
  const from = Math.min(7, hours.findIndex((count) => count > 0));
  const shown = hours.slice(from, Math.max(22, hours.findLastIndex((count) => count > 0)) + 1);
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

type Stores = NonNullable<WrappedStats["stores"]>;

function StoreMap({ stores }: { stores: Stores }) {
  const most = stores.dots[0]?.visits ?? 1;
  return (
    <figure>
      <svg
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        role="img"
        aria-label={`Kaart van Nederland met ${stores.dots.length} winkels`}
        className="h-[min(44dvh,30rem)] w-auto max-w-full sm:h-[min(64dvh,40rem)]"
      >
        <path d={MAP_OUTLINE} className="fill-spinazie stroke-sla" strokeWidth={0.6} strokeLinejoin="round" />
        {/* The favorite comes first in the list and is drawn last, on top of its neighbours. */}
        {stores.dots
          .map(({ x, y, visits }, i) => (
            <circle
              key={`${x} ${y}`}
              cx={x}
              cy={y}
              r={3 + 5 * Math.sqrt(visits / most)}
              strokeWidth={1}
              className={`stroke-aubergine ${i === 0 ? "fill-vla" : "fill-kauwgom"}`}
            />
          ))
          .reverse()}
      </svg>
      <figcaption className="text-sm">Kaart: © OpenStreetMap-bijdragers, CBS en Kadaster</figcaption>
    </figure>
  );
}

const favoriteNote = ({ count, favorite, offMap }: Stores) =>
  [
    `${count === 1 ? "Je ging altijd naar" : "Je vaste stek:"} ${favorite.street} in ${favorite.city}${count === 1 ? "" : `, ${times(favorite.visits)}`}.`,
    offMap === 1 && "1 winkel staat niet op de kaart.",
    offMap > 1 && `${offMap} winkels staan niet op de kaart.`,
  ]
    .filter(Boolean)
    .join(" ");

/** Two price tags from the shelf: the old price struck through, the new one big. */
function PriceTag({ label, change }: { label: string; change: PriceChange }) {
  return (
    <div className="flex w-full max-w-sm flex-col gap-1 bg-vla px-5 py-4 text-aubergine">
      <span className="font-bold">{label}</span>
      <span className="text-xl leading-tight font-medium">{change.name}</span>
      <span className="mt-1 flex items-baseline gap-3">
        <s className="text-lg">{euro(change.from)}</s>
        <span className="sign text-4xl">{euro(change.to)}</span>
      </span>
    </div>
  );
}

function spentHeadline([before, after]: Pair, year: number) {
  const difference = Math.round(after - before);
  if (difference === 0) return `Je gaf evenveel uit als in ${year}`;
  return `Je gaf ${wholeEuro(Math.abs(difference))} ${difference > 0 ? "meer" : "minder"} uit dan in ${year}`;
}

function Versus({ comparison, year }: { comparison: YearComparison; year: number }) {
  const { visits, spent, averageReceipt, savedShare, uniqueProducts, started, stopped } = comparison;
  const count = (n: number) => n.toLocaleString("nl-NL");
  const rows: [label: string, pair: Pair | null, format: (n: number) => string][] = [
    ["Bezoeken", visits, count],
    ["Uitgegeven", spent, wholeEuro],
    ["Gemiddelde bon", averageReceipt, euro],
    ["Korting", savedShare, percent],
    ["Soorten producten", uniqueProducts, count],
  ];
  const habits = ([["Nieuw op je band", started], ["Niet meer gekocht", stopped]] as const).filter(
    ([, names]) => names && names.length > 0,
  );
  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-14">
      <table className="receipt-paper w-full max-w-md bg-melk text-aubergine">
        <thead>
          <tr className="sign text-2xl">
            <td />
            <th scope="col" className="px-3 pt-4 pb-1 text-right">{year - 1}</th>
            <th scope="col" className="pt-4 pr-5 pb-1 text-right">{year}</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map(([label, pair, format]) =>
            pair && (
              <tr key={label}>
                <th scope="row" className="py-1 pl-5 text-left leading-tight font-medium">{label}</th>
                <td className="px-3 py-1 text-right">{format(pair[0])}</td>
                <td className="py-1 pr-5 text-right font-bold">{format(pair[1])}</td>
              </tr>
            ),
          )}
        </tbody>
        <tfoot aria-hidden="true"><tr><td className="h-8" /></tr></tfoot>
      </table>
      {habits.length > 0 && (
        <dl className="flex max-w-md flex-col gap-3 text-lg leading-snug sm:gap-6 sm:text-xl">
          {habits.map(([label, names]) => (
            <div key={label}>
              <dt className="font-bold">{label}</dt>
              <dd>{names?.join(", ")}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export function buildSlides(stats: WrappedStats, example: boolean): Slide[] {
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
            {stats.visits === 1
              ? `Dat was in ${stats.busiestMonth.name}.`
              : `Gemiddeld elke ${days} dagen. In ${stats.busiestMonth.name} kwam je het vaakst: ${times(stats.busiestMonth.visits)}.`}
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
    stats.stores !== null && {
      id: "stores",
      label: "Je winkels",
      grocery: "bottle",
      color: "bg-bosbes text-melk",
      content: (
        <div className="flex flex-col gap-4 sm:flex-row-reverse sm:items-center sm:justify-end sm:gap-16">
          <StoreMap stores={stats.stores} />
          <div className="flex max-w-lg flex-col gap-4 sm:gap-8">
            <Headline>
              {stats.stores.count === 1 ? "Trouw aan één winkel" : `Je kwam in ${stats.stores.count} winkels`}
            </Headline>
            <Note>{favoriteNote(stats.stores)}</Note>
          </div>
        </div>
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
    stats.prices !== null && {
      id: "prices",
      label: "Prijzen",
      grocery: "can",
      color: "bg-radijs text-melk",
      content: (
        <>
          <Headline>{priceHeadline("Je vaste boodschappen", stats.prices.change)}</Headline>
          <div className="flex flex-col gap-3 sm:flex-row sm:gap-6">
            {stats.prices.up && <PriceTag label="Grootste stijger" change={stats.prices.up} />}
            {stats.prices.down && <PriceTag label="Grootste daler" change={stats.prices.down} />}
          </div>
          <Note>
            Gemeten met {stats.prices.products} producten die je vaker kocht, zonder bonuskorting.{" "}
            <Link href={example ? "/voorbeeld/prijzen" : "/prijzen"} className="font-bold underline underline-offset-4">
              Bekijk alle prijzen
            </Link>
          </Note>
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
    stats.comparison !== null && {
      id: "comparison",
      label: "Jaar tegen jaar",
      grocery: "jar",
      color: "bg-mandarijn text-aubergine",
      content: (
        <>
          <Headline>{spentHeadline(stats.comparison.spent, stats.year - 1)}</Headline>
          <Versus comparison={stats.comparison} year={stats.year} />
          <p className="text-base font-medium">Allebei tot en met {shortDate(stats.comparison.until)}.</p>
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
      id: "leaderboard",
      label: "Ranglijst",
      grocery: "carrot",
      color: "bg-sla text-aubergine",
      content: <JoinSlide stats={stats} example={example} />,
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
