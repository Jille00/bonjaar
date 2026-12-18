import { compareYears } from "./comparison.ts";
import { readable, summarizePurchases } from "./insights.ts";
import { MAP_STORES } from "./netherlands.ts";
import { comparePrices, countPieces, NOT_GROCERIES } from "./prices.ts";
import { dutchTime } from "./time.ts";
import type { Persona, PriceChange, Receipt, WrappedPayload, WrappedStats } from "./types.ts";

const WEEKDAYS = ["maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag", "zondag"];
const MONTHS = [
  "januari", "februari", "maart", "april", "mei", "juni",
  "juli", "augustus", "september", "oktober", "november", "december",
];

/** With fewer products that have a Nutri-Score, the share with a good one is left out. */
const MIN_SCORED = 10;

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const indexOfMax = (values: number[]) => values.indexOf(Math.max(...values));

function countProducts(receipts: Receipt[]) {
  const products = new Map<number | string, { name: string; quantity: number; receipts: number }>();
  for (const receipt of receipts) {
    const seen = new Set<number | string>();
    for (const p of receipt.products) {
      if (NOT_GROCERIES.test(p.name) || p.quantity <= 0) continue;
      // Some lines have no product id, so those are told apart by name.
      const key = p.id > 0 ? p.id : p.name;
      const entry = products.get(key) ?? { name: p.name, quantity: 0, receipts: 0 };
      // Loose products have a weight in kilos, so those count once per line.
      entry.quantity += Number.isInteger(p.quantity) ? p.quantity : 1;
      if (!seen.has(key)) entry.receipts += 1;
      seen.add(key);
      products.set(key, entry);
    }
  }
  return [...products.values()].sort((a, b) => b.quantity - a.quantity);
}

function splitCategories(receipts: Receipt[]) {
  const spent = new Map<string, number>();
  let known = 0;
  let all = 0;
  for (const p of receipts.flatMap((r) => r.products)) {
    if (NOT_GROCERIES.test(p.name)) continue;
    all += p.amount;
    if (!p.category) continue;
    known += p.amount;
    const name = p.category.split("/")[0].trim();
    spent.set(name, (spent.get(name) ?? 0) + p.amount);
  }
  // With half of the groceries unknown, the split would say more about matching than shopping.
  if (known <= 0 || known / all < 0.5) return [];
  return [...spent]
    .map(([name, amount]) => ({ name, share: amount / known }))
    .sort((a, b) => b.share - a.share)
    .slice(0, 5);
}

function countStores(receipts: Receipt[]): WrappedStats["stores"] {
  const visited = new Map<string, { street: string; city: string; visits: number }>();
  for (const { store } of receipts) {
    if (!store) continue;
    const code = store.postalCode.replace(/\s/g, "").toUpperCase();
    const entry = visited.get(code) ?? { street: readable(store.street), city: readable(store.city), visits: 0 };
    entry.visits += 1;
    visited.set(code, entry);
  }
  if (visited.size === 0) return null;

  const positions = new Map(
    MAP_STORES.split(",").map((line) => {
      const [code, x, y] = line.split(" ");
      return [code, { x: Number(x), y: Number(y) }] as const;
    }),
  );
  const sorted = [...visited].sort((a, b) => b[1].visits - a[1].visits);
  const dots = sorted.flatMap(([code, { visits }]) => {
    const position = positions.get(code);
    return position ? [{ ...position, visits }] : [];
  });
  return { count: visited.size, favorite: sorted[0][1], dots, offMap: visited.size - dots.length };
}

/** The short version for the story. The page about prices shows everything. */
function summarizePrices(receipts: Receipt[]): WrappedStats["prices"] {
  const report = comparePrices(receipts);
  if (!report) return null;
  const change = ({ name, from, to }: PriceChange): PriceChange => ({ name, from, to });
  const up = report.items[0];
  const down = report.items[report.items.length - 1];
  return {
    change: report.change,
    products: report.items.length,
    up: up.to > up.from ? change(up) : null,
    down: down.to < down.from ? change(down) : null,
  };
}

function pickPersona(input: {
  visitsPerWeek: number;
  savedShare: number;
  averageReceipt: number;
  rushShare: number;
  earlyShare: number;
  topProduct?: { name: string; receipts: number };
  visits: number;
}): Persona {
  const percent = (n: number) => `${Math.round(n * 100)}%`;
  const habit = input.topProduct ? input.topProduct.receipts / input.visits : 0;
  // Each score is the habit divided by what counts as a lot, so 1 means "clearly you".
  const candidates: (Persona & { score: number })[] = [
    {
      score: input.savedShare / 0.15,
      name: "De bonusjager",
      reason: `Je haalde ${percent(input.savedShare)} van je boodschappen af met korting.`,
    },
    {
      score: input.visitsPerWeek / 4,
      name: "De vaste gast",
      reason: `Je stond gemiddeld ${input.visitsPerWeek.toLocaleString("nl-NL", { maximumFractionDigits: 1 })} keer per week in de winkel.`,
    },
    {
      score: input.rushShare / 0.4,
      name: "De spitsloper",
      reason: `${percent(input.rushShare)} van je bezoeken was doordeweeks tussen 17 en 19 uur.`,
    },
    {
      score: input.earlyShare / 0.35,
      name: "De vroege vogel",
      reason: `${percent(input.earlyShare)} van je boodschappen deed je vóór 10 uur.`,
    },
    {
      score: input.averageReceipt / 70,
      name: "De voorraadkast",
      reason: "Jij gaat niet vaak, maar dan is de kar ook echt vol.",
    },
    {
      score: habit / 0.4,
      name: "Het gewoontedier",
      reason: `Op ${percent(habit)} van je bonnen stond hetzelfde: ${input.topProduct?.name ?? "je favoriet"}.`,
    },
  ];
  const best = candidates.reduce((a, b) => (b.score > a.score ? b : a));
  if (best.score < 0.8) {
    return {
      name: "De improvisator",
      reason: "Geen vaste dag, geen vast uur, geen vast lijstje. Jij ziet wel.",
    };
  }
  return { name: best.name, reason: best.reason };
}

/** Returns null when there are no receipts to tell a story about. */
export function computeStats(payload: WrappedPayload): WrappedStats | null {
  const receipts = payload.receipts
    .filter((r) => dutchTime(r.date).year === payload.year)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  if (receipts.length === 0) return null;

  const times = receipts.map((r) => dutchTime(r.date));
  const weekdays = Array<number>(7).fill(0);
  const hours = Array<number>(24).fill(0);
  const months = Array<number>(12).fill(0);
  for (const t of times) {
    weekdays[t.weekday] += 1;
    hours[t.hour] += 1;
    months[t.month] += 1;
  }

  const visits = receipts.length;
  const last = times[times.length - 1];
  // Someone whose history starts halfway through the year should not look like a rare visitor.
  const start = payload.historyStart ? dutchTime(payload.historyStart) : null;
  const firstDay = start?.year === payload.year ? start.dayOfYear : 1;
  const days = Math.max(1, last.dayOfYear - firstDay + 1);

  const comparison = compareYears(payload);
  const spent = sum(receipts.map((r) => r.total));
  const saved = sum(receipts.map((r) => Math.abs(r.discount)));
  const savedShare = spent + saved > 0 ? saved / (spent + saved) : 0;
  const biggest = receipts.reduce((a, b) => (b.total > a.total ? b : a));
  const products = countProducts(countPieces(receipts));
  const share = (test: (t: (typeof times)[number]) => boolean) => times.filter(test).length / visits;
  const month = indexOfMax(months);
  const bought = summarizePurchases(receipts);
  const scored = bought.nutriScore;

  return {
    year: payload.year,
    missing: payload.missing,
    visits,
    daysBetweenVisits: days / visits,
    busiestMonth: { name: MONTHS[month], visits: months[month] },
    visitsChange: comparison && comparison.visits[1] - comparison.visits[0],
    weekdays,
    hours,
    topWeekday: WEEKDAYS[indexOfMax(weekdays)],
    topHour: indexOfMax(hours),
    topProducts: products.slice(0, 5).map(({ name, quantity }) => ({ name, quantity })),
    uniqueProducts: products.length,
    categories: splitCategories(receipts),
    spent,
    averageReceipt: spent / visits,
    biggestReceipt: { total: biggest.total, date: biggest.date },
    saved,
    savedShare,
    stores: countStores(receipts),
    prices: summarizePrices(receipts),
    choices: {
      bags: bought.bags.count,
      organicShare: bought.organic?.share ?? 0,
      // A few products with a score say nothing about a whole year.
      goodScoreShare: scored && scored.products >= MIN_SCORED ? scored.shares.A + scored.shares.B : null,
    },
    comparison,
    persona: pickPersona({
      visitsPerWeek: visits / Math.max(1, days / 7),
      savedShare,
      averageReceipt: spent / visits,
      rushShare: share((t) => t.weekday < 5 && (t.hour === 17 || t.hour === 18)),
      earlyShare: share((t) => t.hour < 10),
      topProduct: products[0],
      visits,
    }),
  };
}
