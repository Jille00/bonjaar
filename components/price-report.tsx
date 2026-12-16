"use client";

import { useState } from "react";
import { euro, monthName, priceHeadline, signedPercent } from "@/lib/wrapped/format";
import type { PriceItem, PriceReport } from "@/lib/wrapped/types";
import { PriceChart } from "./price-chart";

const SHOWN = 12;
const shortMonth = (month: string) => `${monthName(month, true)} ${month.slice(0, 4)}`;
const products = (count: number) => (count === 1 ? "1 product" : `${count.toLocaleString("nl-NL")} producten`);

export const pill = (selected: boolean) =>
  `cursor-pointer rounded-full px-5 py-2.5 font-bold ${selected ? "bg-vla text-aubergine" : "bg-aubergine text-melk"}`;

function Categories({ categories }: { categories: PriceReport["categories"] }) {
  // The zero line moves along, so that a list with only rises uses the full width.
  const low = Math.min(0, ...categories.map(({ change }) => change));
  const high = Math.max(0, ...categories.map(({ change }) => change));
  const range = high - low || 1;
  return (
    <section className="mt-20 max-w-4xl">
      <h3 className="sign text-[clamp(1.8rem,5vw,3.2rem)]">Per schap</h3>
      <ul className="mt-6 flex flex-col gap-4">
        {categories.map(({ name, change, products: count }) => (
          <li key={name}>
            <p className="flex items-baseline justify-between gap-4 text-lg font-bold">
              <span>
                {name} <span className="font-medium">({products(count)})</span>
              </span>
              <span className="text-2xl tabular-nums">{signedPercent(change)}</span>
            </p>
            <div className="relative mt-1 h-4" aria-hidden="true">
              <span
                className={`absolute inset-y-0 ${change > 0 ? "rounded-r-sm bg-vla" : "rounded-l-sm bg-sla"}`}
                style={{
                  left: `${((Math.min(change, 0) - low) / range) * 100}%`,
                  width: `${(Math.abs(change) / range) * 100}%`,
                }}
              />
              <span className="absolute -inset-y-1 w-px bg-melk" style={{ left: `${(-low / range) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ItemRow({ item: { name, from, to, since, until } }: { item: PriceItem }) {
  return (
    <li className="flex items-center gap-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-lg leading-tight font-bold wrap-break-word">{name}</p>
        <p className="text-sm">
          {shortMonth(since)} tot {shortMonth(until)}
        </p>
      </div>
      <p className="shrink-0 text-right tabular-nums">
        <s className="mr-2">{euro(from)}</s>
        <span className="sign text-2xl">{euro(to)}</span>
        <span className="block text-sm font-bold">{signedPercent(to / from - 1)}</span>
      </p>
    </li>
  );
}

function Items({ items }: { items: PriceItem[] }) {
  const up = items.filter(({ from, to }) => to > from);
  const down = items.filter(({ from, to }) => to < from).reverse();
  const same = items.length - up.length - down.length;
  const [direction, setDirection] = useState<"up" | "down">(up.length > 0 || down.length === 0 ? "up" : "down");
  const [showsAll, setShowsAll] = useState(false);
  const list = direction === "up" ? up : down;
  return (
    <section className="mt-20 max-w-2xl">
      <h3 className="sign text-[clamp(1.8rem,5vw,3.2rem)]">Per product</h3>
      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Richting">
        {([["up", "Duurder", up], ["down", "Goedkoper", down]] as const).map(([id, label, group]) => (
          <button
            key={id}
            type="button"
            aria-pressed={direction === id}
            onClick={() => {
              setDirection(id);
              setShowsAll(false);
            }}
            className={pill(direction === id)}
          >
            {label} ({group.length})
          </button>
        ))}
      </div>
      <div className="receipt-paper mt-4 bg-melk px-5 pt-4 text-aubergine sm:px-8">
        {list.length === 0 ? (
          <p className="py-3 text-lg">Geen enkel product werd {direction === "up" ? "duurder" : "goedkoper"}.</p>
        ) : (
          <ul>
            {(showsAll ? list : list.slice(0, SHOWN)).map((item, i) => (
              <ItemRow key={`${item.name} ${i}`} item={item} />
            ))}
          </ul>
        )}
        {!showsAll && list.length > SHOWN && (
          <button type="button" onClick={() => setShowsAll(true)} className="mt-3 cursor-pointer text-lg font-bold underline underline-offset-4">
            Toon alle {list.length}
          </button>
        )}
      </div>
      {same > 0 && <p className="mt-4 text-lg font-medium">{products(same)} {same === 1 ? "bleef" : "bleven"} even duur.</p>}
    </section>
  );
}

export function PriceReportView({ report, subject }: { report: PriceReport; subject: string }) {
  const { change, extra, months, categories, items } = report;
  const cost = extra === null || Math.abs(extra) < 0.01 ? null : euro(Math.abs(extra));
  return (
    <>
      <h2 className="sign max-w-5xl text-[clamp(2.4rem,8vw,6rem)]">{priceHeadline(subject, change)}</h2>
      <p className="mt-6 mb-12 max-w-2xl text-xl leading-snug font-medium">
        Van {monthName(months[0].month)} tot en met {monthName(months[months.length - 1].month)}, gemeten met{" "}
        {products(items.length)}.{" "}
        {cost && `Alle prijswijzigingen samen ${extra! > 0 ? "kostten" : "scheelden"} je ${cost}. `}
        Bonuskorting telt niet mee.
      </p>
      <PriceChart months={months} />
      {categories.length > 1 && <Categories categories={categories} />}
      <Items items={items} />
    </>
  );
}
