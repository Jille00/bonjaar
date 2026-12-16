import type { Receipt, Store, WrappedPayload } from "./types.ts";

const SHELF: [name: string, price: number, weight: number, category: string][] = [
  ["Bananen", 1.39, 30, "Groente, aardappelen en fruit"],
  ["Halfvolle melk", 1.25, 25, "Zuivel, eieren"],
  ["Volkoren bolletjes", 1.89, 19, "Bakkerij"],
  ["Roerbakgroente Italiaans", 2.49, 16, "Groente, aardappelen en fruit"],
  ["Hummus naturel", 1.99, 15, "Borrel, chips, snacks"],
  ["Griekse yoghurt", 2.35, 13, "Zuivel, eieren"],
  ["Avocado's", 2.79, 11, "Groente, aardappelen en fruit"],
  ["Pindakaas", 3.49, 6, "Ontbijtgranen, beleg"],
  ["Penne", 1.15, 9, "Pasta, rijst, wereldkeuken"],
  ["Tomatenblokjes", 0.89, 10, "Soepen, sauzen, kruiden"],
  ["Paprikachips", 1.79, 8, "Borrel, chips, snacks"],
  ["Oude kaas 48+", 6.99, 6, "Kaas, vleeswaren"],
  ["Filterkoffie", 7.49, 4, "Koffie, thee"],
  ["Pure chocolade", 2.29, 8, "Koek, snoep, chocolade"],
  ["Scharreleieren", 3.19, 8, "Zuivel, eieren"],
  ["Diepvriespizza", 3.69, 5, "Diepvries"],
];

/** Price changes during the year: the day they start and the new price. */
const NEW_PRICES: Record<string, [day: number, price: number][]> = {
  "Halfvolle melk": [[60, 1.29], [245, 1.35]],
  "Bananen": [[121, 1.45], [214, 1.39], [290, 1.49]],
  "Filterkoffie": [[46, 7.99], [182, 8.29]],
  "Pure chocolade": [[91, 2.49], [182, 2.79]],
  "Griekse yoghurt": [[182, 2.49]],
  "Scharreleieren": [[75, 3.35], [182, 2.89]],
  "Tomatenblokjes": [[152, 0.85]],
  "Volkoren bolletjes": [[270, 1.95]],
};

const priceOn = (day: number, name: string, price: number) =>
  (NEW_PRICES[name] ?? []).reduce((current, [start, next]) => (day >= start ? next : current), price);

/** Last year had other habits: these were only bought then, instead of the ones that are new this year. */
const OLD_HABITS: Record<string, [id: number, name: string]> = {
  "Hummus naturel": [101, "Filet americain"],
  "Griekse yoghurt": [102, "Vanillevla"],
};

const STORES: [street: string, city: string, postalCode: string, weight: number][] = [
  ["Händelstraat", "Utrecht", "3533GH", 62],
  ["Hammarskjöldhof", "Utrecht", "3527HE", 18],
  ["Grote Houtstraat", "Haarlem", "2011SZ", 8],
  ["Stevensbloem", "Leiden", "2331JA", 4],
  ["Grote Krocht", "Zandvoort", "2042LT", 3],
  ["Dierenriemstraat", "Groningen", "9742AK", 2],
  ["Plein 1992", "Maastricht", "6221JP", 2],
  ["Waalderstraat", "Den Burg", "1791EC", 1],
];

/** Small seeded generator, so the example is the same on every visit. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function pick(weights: number[], random: () => number) {
  let ticket = random() * weights.reduce((total, weight) => total + weight, 0);
  return Math.max(0, weights.findIndex((weight) => (ticket -= weight) < 0));
}

function pickStore(random: () => number): Store {
  const [street, city, postalCode] = STORES[pick(STORES.map((store) => store[3]), random)];
  return { street, city, postalCode };
}

function makeReceipt(day: number, year: number, random: () => number, store: Store): Receipt {
  const weekend = [0, 6].includes(new Date(Date.UTC(year, 0, day)).getUTCDay());
  const hour = weekend ? 10 + Math.floor(random() * 5) : random() < 0.6 ? 16 : 11 + Math.floor(random() * 8);
  const products = new Map<number, Receipt["products"][number]>();
  for (let i = 0; i < 4 + Math.floor(random() * (weekend ? 14 : 7)); i++) {
    const index = pick(SHELF.map((item) => item[2]), random);
    const [name, oldPrice, , category] = SHELF[index];
    const price = priceOn(day, name, oldPrice);
    const line = products.get(index) ?? { id: index + 1, name, quantity: 0, amount: 0, category };
    line.quantity += 1;
    line.amount += price;
    products.set(index, line);
  }
  const gross = [...products.values()].reduce((total, p) => total + p.amount, 0);
  const discount = gross * random() * 0.22;
  return {
    date: new Date(Date.UTC(year, 0, day, hour, Math.floor(random() * 60))).toISOString(),
    total: gross - discount,
    discount,
    store,
    products: [...products.values()],
  };
}

/** The same shelf a year earlier, a bit cheaper. */
function makeOlderReceipt(day: number, year: number, random: () => number, store: Store): Receipt {
  const receipt = makeReceipt(day, year, random, store);
  const products = receipt.products.map((p) => {
    const [id, name] = OLD_HABITS[p.name] ?? [p.id, p.name];
    return { ...p, id, name, amount: (Math.round((p.amount / p.quantity) * 96) / 100) * p.quantity };
  });
  return { ...receipt, total: receipt.total * 0.96, discount: receipt.discount * 0.8, products };
}

export function samplePayload(): WrappedPayload {
  const year = 2026;
  const random = seeded(2026);
  const storeRandom = seeded(7);
  const receipts: Receipt[] = [];
  const previousReceipts: Receipt[] = [];
  const olderRandom = seeded(2025);
  for (let day = 1; day <= 348; day++) {
    if (random() < 0.41) receipts.push(makeReceipt(day, year, random, pickStore(storeRandom)));
    if (random() < 0.36) previousReceipts.push(makeOlderReceipt(day, year - 1, olderRandom, pickStore(olderRandom)));
  }
  return {
    version: 1,
    year,
    missing: 0,
    historyStart: `${year - 2}-03-01T12:00:00.000Z`,
    previous: previousReceipts.map(({ date, total }) => ({ date, total })),
    receipts,
    previousReceipts,
  };
}
