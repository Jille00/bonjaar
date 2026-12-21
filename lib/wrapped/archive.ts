import { dutchTime } from "./time.ts";
import type { Receipt, WrappedPayload } from "./types.ts";

/** The iPhone app saves the receipts of all years together. */
export type SavedReceipt = Receipt & {
  id: string;
  /** Set when the products and the discount could not be loaded. The next import tries again. */
  isPartial?: boolean | null;
};

/** One receipt with a broken date shouldn't take the others along. */
export const withDate = (receipts: SavedReceipt[]) => receipts.filter((r) => !Number.isNaN(Date.parse(r.date)));

export type YearSummary = {
  year: number;
  visits: number;
  spent: number;
  /** Set for the first year of the history, which often starts halfway through. */
  since: string | null;
};

const oldestDate = (receipts: SavedReceipt[]) =>
  receipts.reduce<string | null>(
    (oldest, r) => (oldest === null || Date.parse(r.date) < Date.parse(oldest) ? r.date : oldest),
    null,
  );

/** Newest year first. */
export function summarizeYears(receipts: SavedReceipt[]): YearSummary[] {
  const years = new Map<number, YearSummary>();
  for (const receipt of receipts) {
    const { year } = dutchTime(receipt.date);
    const summary = years.get(year) ?? { year, visits: 0, spent: 0, since: null };
    summary.visits += 1;
    summary.spent += receipt.total;
    years.set(year, summary);
  }
  const start = oldestDate(receipts);
  if (start !== null) {
    const { year, dayOfYear } = dutchTime(start);
    const first = years.get(year);
    // Someone who first shopped in mid January still has a full year.
    if (first && dayOfYear > 31) first.since = start;
  }
  return [...years.values()].sort((a, b) => b.year - a.year);
}

/** One year of the saved receipts, in the shape that computeStats expects. */
export function payloadForYear(receipts: SavedReceipt[], year: number): WrappedPayload {
  const inYear = (wanted: number) => receipts.filter((r) => dutchTime(r.date).year === wanted);
  const previousReceipts = inYear(year - 1);
  const current = inYear(year);
  return {
    version: 1,
    year,
    missing: current.filter((r) => r.isPartial).length,
    historyStart: oldestDate(receipts),
    previous: previousReceipts.map(({ date, total }) => ({ date, total })),
    receipts: current,
    previousReceipts,
  };
}
