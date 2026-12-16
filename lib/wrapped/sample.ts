import type { Receipt, WrappedPayload } from "./types.ts";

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

/** Small seeded generator, so the example is the same on every visit. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function pickProduct(random: () => number) {
  let ticket = random() * SHELF.reduce((total, item) => total + item[2], 0);
  return Math.max(0, SHELF.findIndex((item) => (ticket -= item[2]) < 0));
}

function makeReceipt(day: number, year: number, random: () => number): Receipt {
  const weekend = [0, 6].includes(new Date(Date.UTC(year, 0, day)).getUTCDay());
  const hour = weekend ? 10 + Math.floor(random() * 5) : random() < 0.6 ? 16 : 11 + Math.floor(random() * 8);
  const products = new Map<number, Receipt["products"][number]>();
  for (let i = 0; i < 4 + Math.floor(random() * (weekend ? 14 : 7)); i++) {
    const index = pickProduct(random);
    const [name, price, , category] = SHELF[index];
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
    products: [...products.values()],
  };
}

export function samplePayload(): WrappedPayload {
  const year = 2026;
  const random = seeded(2026);
  const receipts: Receipt[] = [];
  const previous: WrappedPayload["previous"] = [];
  for (let day = 1; day <= 348; day++) {
    if (random() < 0.41) receipts.push(makeReceipt(day, year, random));
    if (random() < 0.36) previous.push({ date: new Date(Date.UTC(year - 1, 0, day, 12)).toISOString(), total: 25 });
  }
  return { version: 1, year, missing: 0, historyStart: `${year - 2}-03-01T12:00:00.000Z`, previous, receipts };
}
