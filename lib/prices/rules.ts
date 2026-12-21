import { reportPrices, type PriceSeries } from "../wrapped/prices.ts";
import { dutchMonth } from "../wrapped/time.ts";
import type { PricePoint, PriceReport } from "../wrapped/types.ts";

/**
 * The database counts how many people saw a price: "12345|2026-03|129|Halfvolle melk|Zuivel" → 4.
 * The counts of one person are not connected, so nobody's groceries can be put back together.
 */
export type Counts = Map<string, number>;
export type SharedPrices = { people: number; report: PriceReport | null };

/** A price only shows once this many people saw it. This hides rare products and made-up prices. */
export const MIN_PEOPLE = 3;
/** Long enough to say something about a price change. */
const MIN_MONTHS_APART = 3;
const MAX_POINTS = 12_000;
/** Nobody buys this many different products in a month. */
export const MAX_PER_MONTH = 500;
const FIRST_YEAR = 2015;

const BLOCKED = /(?<!\p{L})(kanker|tering|tyfus|hoer|kut|neuk|nazi|hitler|nikker|nigger|flikker|mongool|fuck|cunt|porno|verkracht)|www\.|http|\.(nl|com|net|org)(?!\p{L})/iu;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

function cleanText(v: unknown, longest: number): string | null {
  if (typeof v !== "string") return null;
  const text = v.normalize("NFC").replace(/\s+/g, " ").trim();
  // The separator of the database fields can't be part of a name.
  const isPlain = /^[\p{L}\p{M}\p{N} .,'’"&%+*!?()/°:;-]+$/u.test(text);
  return text.length >= 2 && text.length <= longest && isPlain && /\p{L}/u.test(text) && !BLOCKED.test(text) ? text : null;
}

/** Prices of finished months in one year. Anything odd is left out. Null when nothing is usable. */
export function cleanPoints(v: unknown, year: number, now = new Date()): PricePoint[] | null {
  if (!Array.isArray(v) || v.length > MAX_POINTS) return null;
  const current = dutchMonth(now.toISOString());
  const points = new Map<string, PricePoint>();
  const perMonth = new Map<string, number>();
  for (const item of v) {
    if (!isObject(item)) continue;
    const { id, month, cents } = item;
    const name = cleanText(item.name, 80);
    if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0 || !name) continue;
    if (typeof cents !== "number" || !Number.isInteger(cents) || cents < 1 || cents > 20_000) continue;
    if (typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) continue;
    if (Number(month.slice(0, 4)) !== year || month >= current) continue;
    const key = `${id} ${month}`;
    if (!points.has(key)) {
      const count = perMonth.get(month) ?? 0;
      if (count >= MAX_PER_MONTH) continue;
      perMonth.set(month, count + 1);
    }
    points.set(key, { id, name, category: cleanText(item.category, 60), month, cents });
  }
  return points.size > 0 ? [...points.values()] : null;
}

export const fieldOf = ({ id, month, cents, name, category }: PricePoint) =>
  [id, month, cents, name, category ?? ""].join("|");

/** The years to read: one, or everything that can hold prices. */
export const yearsOf = (year: number | null, now = new Date()) =>
  year ? [year] : Array.from({ length: now.getUTCFullYear() - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i);

const monthsBetween = (a: string, b: string) =>
  (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5)) - Number(a.slice(5));

const add = <Key>(counts: Map<Key, number>, key: Key, count: number) => counts.set(key, (counts.get(key) ?? 0) + count);
const mostSeen = <Key>(counts: Map<Key, number>) => [...counts].reduce((a, b) => (b[1] > a[1] ? b : a));

/** The price that most people paid in a month, if enough of them agree. */
function agreedPrice(prices: Map<number, number>) {
  const [cents, people] = mostSeen(prices);
  const all = [...prices.values()].reduce((a, b) => a + b, 0);
  // Products sold by weight cost everyone something else, so they never get a majority.
  return people >= MIN_PEOPLE && people > all / 2 ? { cents, people } : null;
}

export function reportShared(counts: Counts): PriceReport | null {
  type Product = { labels: Map<string, Map<string, number>>; months: Map<string, Map<number, number>> };
  const products = new Map<string, Product>();
  for (const [field, count] of counts) {
    const [id, month, cents, name, category] = field.split("|");
    const product = products.get(id) ?? { labels: new Map(), months: new Map() };
    products.set(id, product);
    const label = `${name}|${category}`;
    product.labels.set(label, add(product.labels.get(label) ?? new Map<string, number>(), month, count));
    product.months.set(month, add(product.months.get(month) ?? new Map<number, number>(), Number(cents), count));
  }

  const series: PriceSeries[] = [];
  for (const { labels, months } of products.values()) {
    const agreed = [...months]
      .flatMap(([month, prices]) => {
        const price = agreedPrice(prices);
        return price ? [{ month, ...price }] : [];
      })
      .sort((a, b) => (a.month < b.month ? -1 : 1));
    if (agreed.length < 2 || monthsBetween(agreed[0].month, agreed[agreed.length - 1].month) < MIN_MONTHS_APART) continue;

    // Counted per month, so that one person can't outvote the rest by sharing many months.
    const votes = new Map([...labels].map(([label, perMonth]) => [label, Math.max(...perMonth.values())]));
    const [label, people] = mostSeen(votes);
    if (people < MIN_PEOPLE) continue;
    const [name, category] = label.split("|");
    const buyers = Math.max(...agreed.map((point) => point.people));
    series.push({
      name,
      category: category || null,
      // Everyone's products count for the same amount of money, so that coffee doesn't drown out milk.
      weight: buyers / agreed[0].cents,
      points: agreed.map(({ month, cents }) => ({ month, cents })),
    });
  }
  return reportPrices(series);
}
