/** What the browser extension hands to the site. Keep in sync with extension/collect.js. */
export type WrappedPayload = {
  version: 1;
  year: number;
  /** Receipts whose details could not be loaded. They are in `receipts` without products or discount. */
  missing: number;
  /** Date of the oldest receipt in the account, used to judge if last year is complete. */
  historyStart: string | null;
  /** Last year's receipts, totals only. */
  previous: { date: string; total: number }[];
  receipts: Receipt[];
  /** Last year's full receipts. Missing from older versions of the extension. */
  previousReceipts?: Receipt[];
};

export type Receipt = {
  /** ISO timestamp in UTC. */
  date: string;
  total: number;
  discount: number;
  /** Missing on receipts from older versions of the extension and the app. */
  store?: Store | null;
  products: ReceiptProduct[];
};

export type Store = { street: string; city: string; postalCode: string };

export type ReceiptProduct = {
  id: number;
  name: string;
  quantity: number;
  amount: number;
  category: string | null;
  /** The pack, such as "ca. 275 g" or "per stuk". The next three are missing on older receipts. */
  size?: string | null;
  brand?: string | null;
  /** The webshop's labels, such as "ORGANIC" and "NUTRISCORE_A". Empty for a product it doesn't have. */
  icons?: string[];
};

export type PriceChange = { name: string; from: number; to: number };

/** The last known price of every month in which a product was seen, oldest first. Months look like "2026-03". */
export type ProductHistory = { name: string; points: { month: string; cents: number }[] };

export type PriceItem = PriceChange & ProductHistory & { since: string; until: string };

/** Food prices according to Statistics Netherlands, from the same start as someone's own line. */
export type OfficialPrices = {
  months: PriceReport["months"];
  /** The last month that both lines have, and the change of each until then. */
  until: string;
  change: number;
  ownChange: number;
};

export type PriceReport = {
  /** For the same basket, so products bought more often weigh more. */
  change: number;
  /** What all changes together cost in euros. Null for the shared prices. */
  extra: number | null;
  /** The cost of the basket, compared with 1 in the first month. */
  months: { month: string; index: number }[];
  /** Biggest rise first. */
  categories: { name: string; change: number; products: number }[];
  items: PriceItem[];
};

/** One price that someone shares. */
export type PricePoint = { id: number; name: string; category: string | null; month: string; cents: number };

/** Two numbers: last year's and this year's, over the same part of the year. */
export type Pair = [before: number, after: number];

export type YearComparison = {
  /** Date of the last receipt that counts. */
  until: string;
  visits: Pair;
  spent: Pair;
  averageReceipt: Pair;
  /** The rest is null when only the totals of last year are known. */
  savedShare: Pair | null;
  uniqueProducts: Pair | null;
  /** Bought often in one of the years and never in the other. */
  started: string[] | null;
  stopped: string[] | null;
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
  /** Products sold by weight count once per line on a receipt. */
  topProducts: { name: string; quantity: number }[];
  uniqueProducts: number;
  /** Empty when too few products have a known category. */
  categories: { name: string; share: number }[];
  spent: number;
  averageReceipt: number;
  biggestReceipt: { total: number; date: string };
  saved: number;
  savedShare: number;
  /** Null when the receipts don't say where they are from. */
  stores: {
    count: number;
    favorite: { street: string; city: string; visits: number };
    /** Positions on the map of netherlands.ts, most visited first. */
    dots: { x: number; y: number; visits: number }[];
    /** Stores without a known position, such as ones that have closed. */
    offMap: number;
  } | null;
  /** How prices on the receipts changed during the year. Null with too little to compare. */
  prices: {
    /** For the same basket, so products bought more often weigh more. */
    change: number;
    products: number;
    up: PriceChange | null;
    down: PriceChange | null;
  } | null;
  /** What the labels say about the groceries. */
  choices: {
    bags: number;
    /** The part of the pieces that is organic. */
    organicShare: number;
    /** The part with Nutri-Score A or B, of the pieces that have a score. Null when too few have one. */
    goodScoreShare: number | null;
  };
  /** Null when last year is missing or incomplete. */
  comparison: YearComparison | null;
  persona: Persona;
};

/** One product with everything someone bought of it in a period. */
export type OwnProduct = {
  name: string;
  /** The shelf, such as "Zuivel, eieren". */
  category: string | null;
  size: string | null;
  brand: string | null;
  organic: boolean;
  /** "A" to "E". */
  nutriScore: string | null;
  /** Products sold by weight count once per line on a receipt. */
  quantity: number;
  spent: number;
  /** On how many receipts it was. */
  receipts: number;
  first: string;
  last: string;
  /** The last known price of every month, oldest first. */
  history: {
    unit: "stuk" | "kilo" | "liter";
    /** For packs that are weighed one by one: the price per kilo is worked out with the usual weight. */
    approximate: boolean;
    points: { month: string; cents: number }[];
  };
};

/** All purchases of a period. See summarizePurchases. */
export type Insights = {
  visits: number;
  spent: number;
  saved: number;
  /** Oldest first. Months without a visit are left out. */
  months: { month: string; spent: number; visits: number }[];
  /** Biggest first. The share is of all groceries, also those without a known shelf. */
  categories: { name: string; spent: number; share: number }[];
  /** Spent on groceries without a known shelf. */
  uncategorized: number;
  /** Biggest first. The share is of all groceries. */
  brands: { name: string; spent: number; share: number }[];
  /** The store where most was spent first. */
  stores: { street: string; city: string; spent: number; visits: number }[];
  /** Most bought first. */
  products: OwnProduct[];
  bags: { count: number; spent: number };
  /** Deposit paid on bottles and cans. */
  deposit: number;
  /** Null without products. */
  organic: { products: number; share: number; spent: number; spentShare: number } | null;
  /** The part of the pieces with each score, of those that have one. Null when none has. */
  nutriScore: { products: number; shares: Record<"A" | "B" | "C" | "D" | "E", number> } | null;
  /** False when no product has the webshop's details yet, so a new import would add them. */
  detailed: boolean;
};
