import type { WrappedStats } from "../wrapped/types.ts";

/** Amounts of money are left out on purpose: they are private, and spending more is no achievement. */
export const BOARDS = ["visits", "stores", "savedShare", "uniqueProducts", "goodScoreShare", "organicShare", "bags"] as const;
export type Board = (typeof BOARDS)[number];
/** Added later, so older apps and entries don't have them. Without one, someone is not on that board. */
const LATER: readonly Board[] = ["goodScoreShare", "organicShare", "bags"];
const SHARES: readonly Board[] = ["savedShare", "goodScoreShare", "organicShare"];

export type Scores = Record<Board, number>;

/** What the database keeps. The id is a hash of the secret key that only the owner has. */
export type Entry = Reports & { name: string; scores: Scores };
export type Reports = {
  /** Who reported the current name. */
  reporters: string[];
  /** Reports of names that this person used before, so that a hidden name can't come back clean. */
  earlier?: { name: string; reporters: string[] }[];
};
export type Row = { id: string; name: string; rank: number; score: number };
export type Leaderboard = {
  year: number;
  people: number;
  boards: Record<Board, Row[]>;
  /** Rank on each board of the person who asked, if they take part. */
  mine: Partial<Record<Board, number>> | null;
};

const SHOWN = 100;
/** After this many reports a name disappears until its owner picks another one. */
const REPORTS_TO_HIDE = 3;

// The app and the browser calculate the scores themselves, so this only stops impossible ones.
const LIMITS: Record<Board, number> = {
  visits: 1500, stores: 1000, savedShare: 0.8, uniqueProducts: 10_000, goodScoreShare: 1, organicShare: 1, bags: 3000,
};

const BLOCKED = [
  "kanker", "tering", "tyfus", "hoer", "kut", "neuk", "nazi", "hitler", "nikker", "nigger", "flikker",
  "mongool", "fuck", "cunt", "porn", "rape", "verkracht", "albertheijn", "bonjaar",
];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;

export const pickScores = (stats: WrappedStats): Scores => ({
  visits: stats.visits,
  stores: stats.stores?.count ?? 0,
  savedShare: stats.savedShare,
  uniqueProducts: stats.uniqueProducts,
  goodScoreShare: stats.choices.goodScoreShare ?? 0,
  organicShare: stats.choices.organicShare,
  bags: stats.choices.bags,
});

/** Returns the cleaned name, or null when it can't be used. */
export function cleanName(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const name = v.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (!/^[\p{L}\p{M}\p{N} .'_-]{2,20}$/u.test(name) || !/\p{L}/u.test(name)) return null;
  const letters = name
    .toLowerCase()
    .normalize("NFD")
    .replace(/0/g, "o").replace(/1/g, "i").replace(/3/g, "e").replace(/4/g, "a")
    .replace(/[^a-z]/g, "");
  return BLOCKED.some((word) => letters.includes(word)) ? null : name;
}

export function cleanScores(v: unknown): Scores | null {
  if (!isObject(v)) return null;
  const scores = {} as Scores;
  for (const board of BOARDS) {
    const score = v[board] === undefined && LATER.includes(board) ? 0 : v[board];
    if (typeof score !== "number" || !(score >= 0 && score <= LIMITS[board])) return null;
    if (!SHARES.includes(board) && !Number.isInteger(score)) return null;
    // Rounded, because nobody needs to know the exact share.
    scores[board] = SHARES.includes(board) ? Math.round(score * 1000) / 1000 : score;
  }
  return scores.visits >= 1 && scores.stores <= scores.visits ? scores : null;
}

export function cleanYear(v: unknown, now = new Date()): number | null {
  const year = Number(v);
  return Number.isInteger(year) && year >= 2015 && year <= now.getUTCFullYear() ? year : null;
}

export const isKey = (v: unknown): v is string =>
  typeof v === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);

/** The hash that idOf makes of a key. */
export const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{20}$/.test(v);

const isSameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The reports that go with a name, for someone who may have had another name until now. */
export function reportsFor(current: (Reports & { name: string }) | null, name: string): Reports {
  if (!current) return { reporters: [] };
  const all = [...(current.earlier ?? []), { name: current.name, reporters: current.reporters }];
  const earlier = all.filter((used) => used.reporters.length > 0 && !isSameName(used.name, name));
  return {
    reporters: all.find((used) => isSameName(used.name, name))?.reporters ?? [],
    ...(earlier.length > 0 && { earlier }),
  };
}

/** Everyone counts once per name. Null when there is nothing to change. */
export const withReport = <Reported extends Reports>(current: Reported | null, visitor: string): Reported | null =>
  current && !current.reporters.includes(visitor)
    ? { ...current, reporters: [...current.reporters, visitor] }
    : null;

const isHidden = (entry: Entry) => entry.reporters.length >= REPORTS_TO_HIDE;

export const isNameTaken = (entries: Map<string, Entry>, name: string, id: string) =>
  [...entries].some(([other, entry]) => other !== id && isSameName(entry.name, name));

export function rank(entries: Map<string, Entry>, year: number, id?: string): Leaderboard {
  const visible = [...entries].filter(([, entry]) => !isHidden(entry));
  const mine: Leaderboard["mine"] = id && entries.has(id) ? {} : null;
  const boards = {} as Leaderboard["boards"];
  for (const board of BOARDS) {
    const rows: Row[] = visible
      .filter(([, entry]) => entry.scores[board] > 0)
      .map(([rowId, entry]) => ({ id: rowId, name: entry.name, rank: 0, score: entry.scores[board] }))
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "nl"));
    // Equal scores share a place.
    rows.forEach((row, i) => {
      row.rank = i > 0 && rows[i - 1].score === row.score ? rows[i - 1].rank : i + 1;
      if (mine && row.id === id) mine[board] = row.rank;
    });
    boards[board] = rows.slice(0, SHOWN);
  }
  return { year, people: visible.length, boards, mine };
}
