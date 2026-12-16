"use client";

import { useMemo, useState } from "react";
import { euro, monthName, signedPercent } from "@/lib/wrapped/format";
import type { ProductHistory } from "@/lib/wrapped/types";

const SHOWN = 8;

/** "Crème" also matches "creme". */
const simple = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const monthAndYear = (month: string) => `${monthName(month, true)} ${month.slice(0, 4)}`;
const monthNumber = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5));

/** A price stays the same until it changes, so the line moves in steps. */
function Steps({ points }: { points: ProductHistory["points"] }) {
  const prices = points.map(({ cents }) => cents);
  const low = Math.min(...prices);
  const range = Math.max(...prices) - low || 1;
  const start = monthNumber(points[0].month);
  const span = monthNumber(points[points.length - 1].month) - start || 1;
  const x = (month: string) => ((monthNumber(month) - start) / span) * 100;
  const y = (cents: number) => 36 - ((cents - low) / range) * 32;
  const path = points.slice(1).reduce(
    (line, { month, cents }) => `${line} H ${x(month)} V ${y(cents)}`,
    `M 0 ${y(points[0].cents)}`,
  );
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-20 w-full overflow-visible" aria-hidden="true">
      <path d={path} className="fill-none stroke-radijs" strokeWidth={3} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function History({ points }: { points: ProductHistory["points"] }) {
  const changes = points.filter(({ cents }, i) => i === 0 || cents !== points[i - 1].cents);
  const last = points[points.length - 1];
  if (points.length === 1) {
    return <p className="pb-4">Eén maand gekocht, in {monthName(last.month)}. Er is dus nog niets te vergelijken.</p>;
  }
  return (
    <div className="pb-5">
      {changes.length > 1 && <Steps points={points} />}
      <ul className="mt-3 flex flex-col gap-1 tabular-nums">
        {changes.map(({ month, cents }, i) => (
          <li key={month} className="flex justify-between gap-4">
            <span>{monthAndYear(month)}</span>
            <span>
              {i > 0 && <span className="mr-3">{signedPercent(cents / changes[i - 1].cents - 1)}</span>}
              <strong>{euro(cents / 100)}</strong>
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2">
        {changes.length === 1 ? "De prijs veranderde niet. " : ""}Laatst gezien in {monthName(last.month)}.
      </p>
    </div>
  );
}

/** Finds one product and shows every price it had. */
export function ProductSearch({ products }: { products: ProductHistory[] }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<ProductHistory>();
  const found = useMemo(() => {
    const words = simple(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    return products.filter(({ name }) => words.every((word) => simple(name).includes(word)));
  }, [products, query]);
  const isSearching = query.trim() !== "";

  return (
    <section className="mt-20 max-w-2xl">
      <h3 className="sign text-[clamp(1.8rem,5vw,3.2rem)]">Zoek een product</h3>
      <label htmlFor="product" className="mt-4 block text-lg font-medium">
        Bekijk elke prijs die een product had, zoals {products[0].name}.
      </label>
      <input
        id="product"
        type="search"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(undefined);
        }}
        autoComplete="off"
        className="mt-3 w-full rounded-sm bg-melk px-4 py-3 text-lg text-aubergine"
      />
      <p className="sr-only" aria-live="polite">{isSearching && `${found.length} gevonden`}</p>
      {isSearching && (
        <div className="receipt-paper mt-3 bg-melk px-5 pt-3 text-aubergine sm:px-8">
          {found.length === 0 && <p className="py-3 text-lg">Geen product gevonden met ‘{query.trim()}’.</p>}
          <ul>
            {found.slice(0, SHOWN).map((product, i) => {
              const isOpen = open === product;
              const last = product.points[product.points.length - 1];
              return (
                <li key={`${product.name} ${i}`}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? undefined : product)}
                    className="flex w-full cursor-pointer items-baseline justify-between gap-4 py-3 text-left text-lg font-bold"
                  >
                    <span className="min-w-0 wrap-break-word underline underline-offset-4">{product.name}</span>
                    <span className="sign shrink-0 text-2xl tabular-nums">{euro(last.cents / 100)}</span>
                  </button>
                  {isOpen && <History points={product.points} />}
                </li>
              );
            })}
          </ul>
          {found.length > SHOWN && <p className="py-2">En nog {found.length - SHOWN}. Typ meer om preciezer te zoeken.</p>}
        </div>
      )}
    </section>
  );
}
