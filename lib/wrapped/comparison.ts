import { NOT_GROCERIES } from "./prices.ts";
import { dutchTime } from "./time.ts";
import type { Receipt, WrappedPayload, YearComparison } from "./types.ts";

/** Buying something this often makes it a habit. */
const HABIT = 3;
const SHOWN_HABITS = 3;

type Totals = { date: string; total: number };
const total = (receipts: Totals[]) => receipts.reduce((spent, r) => spent + r.total, 0);

const discountShare = (receipts: Receipt[]) => {
  const saved = receipts.reduce((discount, r) => discount + Math.abs(r.discount), 0);
  const spent = total(receipts);
  return spent + saved > 0 ? saved / (spent + saved) : 0;
};

function countTimes(receipts: Receipt[]) {
  const products = new Map<number | string, { id: number; name: string; times: number }>();
  for (const receipt of receipts) {
    for (const { id, name, quantity } of receipt.products) {
      if (quantity <= 0 || NOT_GROCERIES.test(name)) continue;
      const key = id > 0 ? id : name;
      const entry = products.get(key) ?? { id, name, times: 0 };
      entry.times += 1;
      products.set(key, entry);
    }
  }
  return [...products.values()].sort((a, b) => b.times - a.times);
}

/** Habits from one period that are nowhere in the other receipts. */
function onlyIn(period: Receipt[], others: Receipt[]) {
  const lines = others.flatMap((r) => r.products);
  // A new package often gets a new number, so the same name counts as the same product.
  const ids = new Set(lines.map(({ id }) => id).filter((id) => id > 0));
  const names = new Set(lines.map(({ name }) => name.toLowerCase()));
  return countTimes(period)
    .filter(({ id, name, times }) => times >= HABIT && !ids.has(id) && !names.has(name.toLowerCase()))
    .slice(0, SHOWN_HABITS)
    .map(({ name }) => name);
}

/** This year against the same part of last year. */
export function compareYears(payload: WrappedPayload): YearComparison | null {
  const { year, historyStart } = payload;
  const start = historyStart ? dutchTime(historyStart) : null;
  // Someone who first shopped in mid January still has a full year.
  const isComplete = start !== null && (start.year < year - 1 || (start.year === year - 1 && start.dayOfYear <= 31));
  const current = payload.receipts
    .filter((r) => dutchTime(r.date).year === year)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  if (!isComplete || current.length === 0) return null;

  const until = current[current.length - 1].date;
  const lastDay = dutchTime(until).dayOfYear;
  const inPeriod = ({ date }: Totals) => {
    const time = dutchTime(date);
    return time.year === year - 1 && time.dayOfYear <= lastDay;
  };
  const before: Totals[] = payload.previous.filter(inPeriod);
  if (before.length === 0) return null;

  const all = payload.previousReceipts;
  const previous = all?.filter(inPeriod);
  return {
    until,
    visits: [before.length, current.length],
    spent: [total(before), total(current)],
    averageReceipt: [total(before) / before.length, total(current) / current.length],
    savedShare: previous ? [discountShare(previous), discountShare(current)] : null,
    uniqueProducts: previous ? [countTimes(previous).length, countTimes(current).length] : null,
    // Against all of last year, so that something from last December isn't called new.
    started: all ? onlyIn(current, all) : null,
    stopped: previous ? onlyIn(previous, current) : null,
  };
}
