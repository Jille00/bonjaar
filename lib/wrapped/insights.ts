import { countPieces, NOT_GROCERIES } from "./prices.ts";
import { readable } from "./stats.ts";
import { dutchMonth } from "./time.ts";
import type { Insights, OwnProduct, Receipt } from "./types.ts";

const BAG = /\btas(je)?\b|draagtas|big shopper/i;
const DEPOSIT = /statiegeld/i;
/** Only the name says so, which misses organic products that don't mention it. */
const ORGANIC = /\bbio(logische?)?\b/i;

/** Everything someone bought in a period, without a top five. */
export function summarizePurchases(receipts: Receipt[]): Insights {
  const months = new Map<string, { month: string; spent: number; visits: number }>();
  const stores = new Map<string, { street: string; city: string; spent: number; visits: number }>();
  const categories = new Map<string, number>();
  const products = new Map<number | string, OwnProduct>();
  const bags = { count: 0, spent: 0 };
  const organic = { pieces: 0, spent: 0 };
  let deposit = 0;
  let pieces = 0;
  let groceries = 0;
  let unknown = 0;

  for (const receipt of countPieces(receipts)) {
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
      const isOrganic = ORGANIC.test(p.name);
      if (isOrganic) {
        organic.pieces += count;
        organic.spent += p.amount;
      }
      const category = p.category?.split("/")[0].trim() || null;
      if (category) categories.set(category, (categories.get(category) ?? 0) + p.amount);
      else unknown += p.amount;

      // Some lines have no product id, so those are told apart by name.
      const key = p.id > 0 ? p.id : p.name;
      const product = products.get(key) ?? {
        name: p.name, category, organic: isOrganic, quantity: 0, spent: 0, receipts: 0,
        first: receipt.date, last: receipt.date,
      };
      product.quantity += count;
      product.spent += p.amount;
      if (!seen.has(key)) product.receipts += 1;
      seen.add(key);
      if (Date.parse(receipt.date) < Date.parse(product.first)) product.first = receipt.date;
      if (Date.parse(receipt.date) > Date.parse(product.last)) product.last = receipt.date;
      products.set(key, product);
    }
  }

  return {
    visits: receipts.length,
    spent: receipts.reduce((all, r) => all + r.total, 0),
    saved: receipts.reduce((all, r) => all + r.discount, 0),
    months: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)),
    categories: [...categories]
      .map(([name, spent]) => ({ name, spent, share: spent / groceries }))
      .sort((a, b) => b.spent - a.spent),
    uncategorized: unknown,
    stores: [...stores.values()].sort((a, b) => b.spent - a.spent),
    products: [...products.values()].sort((a, b) => b.quantity - a.quantity || b.spent - a.spent),
    bags,
    deposit,
    organic:
      pieces > 0
        ? { products: [...products.values()].filter((p) => p.organic).length, share: organic.pieces / pieces, spent: organic.spent, spentShare: groceries > 0 ? organic.spent / groceries : 0 }
        : null,
  };
}
