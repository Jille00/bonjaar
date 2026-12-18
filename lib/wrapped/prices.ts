import { DAY_MS, dutchMonth } from "./time.ts";
import type {
  OfficialPrices, PriceItem, PricePoint, PriceReport, ProductHistory, Receipt, ReceiptProduct,
} from "./types.ts";

/** Lines on a receipt that are not groceries. */
export const NOT_GROCERIES = /statiegeld|zegels?\b|\btas(je)?\b|draagtas|big shopper/i;

/** One product with the last known price of every month in which it was seen, oldest first. */
export type PriceSeries = {
  name: string;
  category: string | null;
  /** How many of this product are in the basket that is followed. */
  weight: number;
  points: { month: string; cents: number }[];
};

const MIN_PRODUCTS = 5;
const MIN_IN_CATEGORY = 3;

const nextMonth = (month: string) => {
  const [year, number] = month.split("-").map(Number);
  return number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, "0")}`;
};

const isPriced = (p: ReceiptProduct) =>
  p.id > 0 && p.quantity > 0 && p.amount > 0 && !NOT_GROCERIES.test(p.name);
const centsOf = (p: ReceiptProduct) => Math.round((p.amount / p.quantity) * 100);
/** Half a kilo of something says nothing about the price on the shelf. */
const isPerPiece = (p: ReceiptProduct) => isPriced(p) && Number.isInteger(p.quantity);

/** A price only explains another one when both are from about the same time. */
const DEAL_WINDOW = 180 * DAY_MS;
const MOST_IN_DEAL = 6;

/**
 * With a deal like "3 for 2.99", a receipt has one line for all three, with a quantity of 1. This
 * gives such a line its real number of pieces, when the product cost exactly a part of it around then.
 */
export function countPieces(receipts: Receipt[]): Receipt[] {
  const seen = new Map<number, { time: number; cents: number }[]>();
  for (const receipt of receipts) {
    const time = Date.parse(receipt.date);
    for (const p of receipt.products) {
      if (isPerPiece(p)) seen.set(p.id, [...(seen.get(p.id) ?? []), { time, cents: centsOf(p) }]);
    }
  }
  return receipts.map((receipt) => {
    const time = Date.parse(receipt.date);
    const products = receipt.products.map((p) => {
      if (!isPerPiece(p)) return p;
      const cents = centsOf(p);
      let pieces = 1;
      for (const other of seen.get(p.id) ?? []) {
        if (Math.abs(other.time - time) > DEAL_WINDOW || cents % other.cents !== 0) continue;
        if (cents / other.cents <= MOST_IN_DEAL) pieces = Math.max(pieces, cents / other.cents);
      }
      return pieces > 1 ? { ...p, quantity: p.quantity * pieces } : p;
    });
    return { ...receipt, products };
  });
}

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/**
 * The receipts from old to new, with only the lines that say something about a price. A price of
 * more than double or less than half the usual one is another package or a deal, so it is left out.
 */
function pricedReceipts(receipts: Receipt[]): Receipt[] {
  const counted = countPieces(receipts).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const prices = new Map<number, number[]>();
  for (const p of counted.flatMap((r) => r.products)) {
    if (isPerPiece(p)) prices.set(p.id, [...(prices.get(p.id) ?? []), centsOf(p)]);
  }
  const usual = new Map([...prices].map(([id, cents]) => [id, median(cents)]));
  const isUsual = (p: ReceiptProduct) => {
    const cents = usual.get(p.id);
    return !cents || !isPerPiece(p) || (centsOf(p) <= cents * 2 && centsOf(p) * 2 >= cents);
  };
  return counted.map((r) => ({ ...r, products: r.products.filter((p) => isPriced(p) && isUsual(p)) }));
}

/**
 * Follows the cost of one basket from month to month, starting at 1. A product counts from the first
 * to the last month in which it was seen, and keeps its last known price in between.
 */
function followBasket(series: PriceSeries[]): PriceReport["months"] {
  const first = (s: PriceSeries) => s.points[0].month;
  const last = (s: PriceSeries) => s.points[s.points.length - 1].month;
  const start = series.map(first).sort()[0];
  const end = series.map(last).sort()[series.length - 1];

  const months = [{ month: start, index: 1 }];
  const position = series.map(() => 0);
  for (let month = nextMonth(start); month <= end; month = nextMonth(month)) {
    let before = 0;
    let after = 0;
    series.forEach((s, i) => {
      if (first(s) >= month || last(s) < month) return;
      before += s.weight * s.points[position[i]].cents;
      if (s.points[position[i] + 1].month === month) position[i] += 1;
      after += s.weight * s.points[position[i]].cents;
    });
    const previous = months[months.length - 1].index;
    months.push({ month, index: before > 0 ? (previous * after) / before : previous });
  }
  return months;
}

const changeOf = (series: PriceSeries[]) => {
  const months = followBasket(series);
  return months[months.length - 1].index - 1;
};

/** Every series needs prices in at least two months. Returns null with too little to compare. */
export function reportPrices(series: PriceSeries[], extra: number | null = null): PriceReport | null {
  if (series.length < MIN_PRODUCTS) return null;
  const categories = new Map<string, PriceSeries[]>();
  for (const s of series) {
    if (s.category) categories.set(s.category, [...(categories.get(s.category) ?? []), s]);
  }
  const months = followBasket(series);
  return {
    change: months[months.length - 1].index - 1,
    extra,
    months,
    categories: [...categories]
      .filter(([, members]) => members.length >= MIN_IN_CATEGORY)
      .map(([name, members]) => ({ name, change: changeOf(members), products: members.length }))
      .sort((a, b) => b.change - a.change),
    items: series
      .map(({ name, points }): PriceItem => {
        const from = points[0];
        const to = points[points.length - 1];
        return { name, from: from.cents / 100, to: to.cents / 100, since: from.month, until: to.month, points };
      })
      .sort((a, b) => b.to / b.from - a.to / a.from || a.name.localeCompare(b.name, "nl")),
  };
}

/** How the prices of someone's regular groceries changed, over any number of years. */
export function comparePrices(receipts: Receipt[]): PriceReport | null {
  type History = PriceSeries & { prices: number[]; from: number; to: number; extra: number };
  const products = new Map<number, History>();
  for (const receipt of pricedReceipts(receipts)) {
    const time = Date.parse(receipt.date);
    const month = dutchMonth(receipt.date);
    for (const p of receipt.products) {
      const cents = centsOf(p);
      const entry = products.get(p.id) ?? {
        name: p.name, category: null, weight: 0, points: [], prices: [], from: time, to: time, extra: 0,
      };
      products.set(p.id, entry);
      // The newest name, because products get renamed.
      entry.name = p.name;
      entry.category = p.category?.split("/")[0].trim() || entry.category;
      entry.weight += p.quantity;
      entry.prices.push(cents);
      entry.extra += (cents - entry.prices[0]) * p.quantity;
      entry.to = time;
      const latest = entry.points[entry.points.length - 1];
      if (latest?.month !== month) entry.points.push({ month, cents });
      // The first month keeps its first price, so that nothing before the next month is missed.
      else if (entry.points.length > 1) latest.cents = cents;
    }
  }
  const compared = [...products.values()].filter(
    ({ prices, from, to }) =>
      prices.length >= 3 &&
      to - from >= 90 * DAY_MS &&
      // Loose vegetables and cheese cost something else every time, because of their weight.
      new Set(prices).size <= prices.length / 2,
  );
  return reportPrices(compared, compared.reduce((total, { extra }) => total + extra, 0) / 100);
}

/** Every product with a price per piece, most often bought first. */
export function productHistories(receipts: Receipt[]): ProductHistory[] {
  const products = new Map<number, ProductHistory & { times: number }>();
  for (const receipt of pricedReceipts(receipts)) {
    const month = dutchMonth(receipt.date);
    for (const p of receipt.products) {
      if (!isPerPiece(p)) continue;
      const entry = products.get(p.id) ?? { name: p.name, points: [], times: 0 };
      products.set(p.id, entry);
      entry.name = p.name;
      entry.times += 1;
      const latest = entry.points[entry.points.length - 1];
      if (latest?.month === month) latest.cents = centsOf(p);
      else entry.points.push({ month, cents: centsOf(p) });
    }
  }
  return [...products.values()].sort((a, b) => b.times - a.times).map(({ name, points }) => ({ name, points }));
}

/**
 * Puts the official index next to someone's own line. Null when it doesn't cover the first month,
 * or when there is no later month to compare.
 */
export function alignOfficial(
  months: PriceReport["months"],
  official: PriceReport["months"],
): OfficialPrices | null {
  const known = new Map(official.map(({ month, index }) => [month, index]));
  const base = known.get(months[0].month);
  if (!base) return null;
  const aligned = months.flatMap(({ month }) => {
    const index = known.get(month);
    return index ? [{ month, index: index / base }] : [];
  });
  if (aligned.length < 2) return null;
  const last = aligned[aligned.length - 1];
  const own = months.find(({ month }) => month === last.month);
  return { months: aligned, until: last.month, change: last.index - 1, ownChange: (own?.index ?? 1) - 1 };
}

/**
 * What someone adds to the shared prices: one price per product per month. No dates, amounts or
 * stores. The current month is left out, because every month is shared once.
 */
export function pricesToShare(receipts: Receipt[], now: string): PricePoint[] {
  const points = new Map<string, PricePoint>();
  for (const receipt of pricedReceipts(receipts)) {
    const month = dutchMonth(receipt.date);
    if (month >= dutchMonth(now)) continue;
    for (const p of receipt.products) {
      if (!isPerPiece(p)) continue;
      const category = p.category?.split("/")[0].trim() || null;
      points.set(`${month} ${p.id}`, { id: p.id, name: p.name, category, month, cents: centsOf(p) });
    }
  }
  return [...points.values()];
}
