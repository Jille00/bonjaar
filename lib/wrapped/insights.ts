import { countPieces, NOT_GROCERIES } from "./prices.ts";
import { dutchMonth } from "./time.ts";
import type { Insights, OwnProduct, Receipt, ReceiptProduct } from "./types.ts";

/** Some receipts shout: "GROTE HOUTSTRAAT". */
export const readable = (name: string) =>
  name === name.toUpperCase()
    ? name.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, before, letter) => before + letter.toUpperCase())
    : name;

const BAG = /\btas(je)?\b|draagtas|big shopper/i;
const DEPOSIT = /statiegeld/i;
/** For products without the webshop's label, the name has to say so. */
const ORGANIC = /\bbio(logische?)?\b/i;
const SCORES = ["A", "B", "C", "D", "E"] as const;
const PACK = /(?:(\d+)\s*x\s*)?(\d+(?:[.,]\d+)?)\s*(kg|kilo|gram|g|liter|ml|cl|l)\b/i;
const PER_UNIT: Record<string, [number, "kilo" | "liter"]> = {
  kg: [1, "kilo"], kilo: [1, "kilo"], gram: [0.001, "kilo"], g: [0.001, "kilo"],
  liter: [1, "liter"], l: [1, "liter"], cl: [0.01, "liter"], ml: [0.001, "liter"],
};

/** The kilos or liters in a pack such as "ca. 275 g" or "6 x 330 ml". Null for "per stuk". */
export function packContents(size: string | null | undefined) {
  const match = size?.match(PACK);
  if (!match) return null;
  const [factor, unit] = PER_UNIT[match[3].toLowerCase()];
  const amount = Number(match[1] ?? 1) * Number(match[2].replace(",", ".")) * factor;
  return amount > 0 ? { amount, unit } : null;
}

/** What one line says about the price: per kilo or liter when the weight or the pack is known. */
function priceOf(p: ReceiptProduct): { unit: OwnProduct["history"]["unit"]; approximate: boolean; cents: number } | null {
  if (p.amount <= 0) return null;
  // Loose products have a weight in kilos.
  if (!Number.isInteger(p.quantity)) return { unit: "kilo", approximate: false, cents: (p.amount / p.quantity) * 100 };
  const pack = packContents(p.size);
  const piece = (p.amount / p.quantity) * 100;
  if (!pack) return { unit: "stuk", approximate: false, cents: piece };
  return { unit: pack.unit, approximate: /^ca\b/i.test(p.size ?? ""), cents: piece / pack.amount };
}

const middle = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Everything someone bought in a period, without a top five. */
export function summarizePurchases(receipts: Receipt[]): Insights {
  const months = new Map<string, { month: string; spent: number; visits: number }>();
  const stores = new Map<string, { street: string; city: string; spent: number; visits: number }>();
  const categories = new Map<string, number>();
  const brands = new Map<string, number>();
  const products = new Map<number | string, OwnProduct>();
  const prices = new Map<number | string, { month: string; cents: number }[]>();
  const bags = { count: 0, spent: 0 };
  const organic = { pieces: 0, spent: 0 };
  const scored = { A: 0, B: 0, C: 0, D: 0, E: 0 };
  let deposit = 0;
  let pieces = 0;
  let groceries = 0;
  let unknown = 0;
  let detailed = false;

  const oldToNew = countPieces(receipts).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  for (const receipt of oldToNew) {
    const month = dutchMonth(receipt.date);
    const inMonth = months.get(month) ?? { month, spent: 0, visits: 0 };
    inMonth.spent += receipt.total;
    inMonth.visits += 1;
    months.set(month, inMonth);

    if (receipt.store) {
      const code = receipt.store.postalCode.replace(/\s/g, "").toUpperCase();
      const store = stores.get(code) ?? {
        street: readable(receipt.store.street), city: readable(receipt.store.city), spent: 0, visits: 0,
      };
      store.spent += receipt.total;
      store.visits += 1;
      stores.set(code, store);
    }

    const seen = new Set<number | string>();
    for (const p of receipt.products) {
      if (p.quantity <= 0) continue;
      // Loose products have a weight in kilos, so those count once per line.
      const count = Number.isInteger(p.quantity) ? p.quantity : 1;
      if (BAG.test(p.name)) {
        bags.count += count;
        bags.spent += p.amount;
        continue;
      }
      if (DEPOSIT.test(p.name) && p.amount > 0) deposit += p.amount;
      if (NOT_GROCERIES.test(p.name)) continue;

      pieces += count;
      groceries += p.amount;
      if (p.icons?.length) detailed = true;
      const isOrganic = (p.icons?.includes("ORGANIC") ?? false) || ORGANIC.test(p.name);
      if (isOrganic) {
        organic.pieces += count;
        organic.spent += p.amount;
      }
      const score = SCORES.find((letter) => p.icons?.includes(`NUTRISCORE_${letter}`)) ?? null;
      if (score) scored[score] += count;
      const category = p.category?.split("/")[0].trim() || null;
      if (category) categories.set(category, (categories.get(category) ?? 0) + p.amount);
      else unknown += p.amount;
      if (p.brand) brands.set(p.brand, (brands.get(p.brand) ?? 0) + p.amount);

      // Some lines have no product id, so those are told apart by name.
      const key = p.id > 0 ? p.id : p.name;
      const price = priceOf(p);
      const product = products.get(key) ?? {
        name: p.name, category, size: p.size ?? null, brand: p.brand ?? null, organic: isOrganic, nutriScore: score,
        quantity: 0, spent: 0, receipts: 0, first: receipt.date, last: receipt.date,
        history: { unit: price?.unit ?? "stuk", approximate: price?.approximate ?? false, points: [] },
      };
      product.quantity += count;
      product.spent += p.amount;
      if (!seen.has(key)) product.receipts += 1;
      seen.add(key);
      product.last = receipt.date;
      products.set(key, product);
      if (price?.unit === product.history.unit) prices.set(key, [...(prices.get(key) ?? []), { month, cents: price.cents }]);
    }
  }

  for (const [key, product] of products) {
    const all = prices.get(key) ?? [];
    const usual = middle(all.map((price) => price.cents));
    // More than double or less than half the usual price is another pack or a deal.
    for (const { month, cents } of all.filter((price) => price.cents <= usual * 2 && price.cents * 2 >= usual)) {
      const latest = product.history.points[product.history.points.length - 1];
      if (latest?.month === month) latest.cents = Math.round(cents);
      else product.history.points.push({ month, cents: Math.round(cents) });
    }
  }

  const withScore = SCORES.reduce((all, letter) => all + scored[letter], 0);
  const list = [...products.values()];
  const biggestFirst = (amounts: Map<string, number>) =>
    [...amounts].map(([name, spent]) => ({ name, spent, share: groceries > 0 ? spent / groceries : 0 })).sort((a, b) => b.spent - a.spent);
  return {
    visits: receipts.length,
    spent: receipts.reduce((all, r) => all + r.total, 0),
    saved: receipts.reduce((all, r) => all + r.discount, 0),
    months: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)),
    categories: biggestFirst(categories),
    uncategorized: unknown,
    brands: biggestFirst(brands),
    stores: [...stores.values()].sort((a, b) => b.spent - a.spent),
    products: list.sort((a, b) => b.quantity - a.quantity || b.spent - a.spent),
    bags,
    deposit,
    organic:
      pieces > 0
        ? {
            products: list.filter((p) => p.organic).length,
            share: organic.pieces / pieces,
            spent: organic.spent,
            spentShare: groceries > 0 ? organic.spent / groceries : 0,
          }
        : null,
    nutriScore:
      withScore > 0
        ? {
            products: list.filter((p) => p.nutriScore).length,
            shares: { A: scored.A / withScore, B: scored.B / withScore, C: scored.C / withScore, D: scored.D / withScore, E: scored.E / withScore },
          }
        : null,
    detailed,
  };
}
