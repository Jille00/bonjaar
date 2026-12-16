/** What the browser extension hands to the site. Keep in sync with extension/collect.js. */
export type WrappedPayload = {
  version: 1;
  year: number;
  /** Receipts whose details could not be loaded. */
  missing: number;
  /** Date of the oldest receipt in the account, used to judge if last year is complete. */
  historyStart: string | null;
  /** Last year's receipts, totals only. */
  previous: { date: string; total: number }[];
  receipts: Receipt[];
};

export type Receipt = {
  /** ISO timestamp in UTC. */
  date: string;
  total: number;
  discount: number;
  products: ReceiptProduct[];
};

export type ReceiptProduct = {
  id: number;
  name: string;
  quantity: number;
  amount: number;
  category: string | null;
};

export type Persona = { name: string; reason: string };

export type WrappedStats = {
  year: number;
  missing: number;
  visits: number;
  daysBetweenVisits: number;
  busiestMonth: { name: string; visits: number };
  /** Change in visits against the same period last year, or null when last year is incomplete. */
  visitsChange: number | null;
  weekdays: number[];
  hours: number[];
  topWeekday: string;
  topHour: number;
  topProducts: { name: string; quantity: number }[];
  uniqueProducts: number;
  /** Empty when too few products have a known category. */
  categories: { name: string; share: number }[];
  spent: number;
  averageReceipt: number;
  biggestReceipt: { total: number; date: string };
  saved: number;
  savedShare: number;
  persona: Persona;
};
