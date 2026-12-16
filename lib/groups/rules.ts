import { cleanName, cleanScores, cleanYear, rank, type Entry, type Leaderboard, type Reports, type Scores } from "../leaderboard/rules.ts";

/** One member, with the scores of every year that they shared. */
export type Member = Reports & { name: string; years: Record<string, Scores> };
export type Group = { name: string; members: Map<string, Member> };
export type GroupBoard = Leaderboard & { group: { code: string; name: string } };

export const MAX_MEMBERS = 50;
/** Without vowels, so that a code never spells a word, and without lookalikes such as 0 and O. */
export const CODE_LETTERS = "BCDFGHJKLMNPQRSTVWXZ23456789";
export const CODE_LENGTH = 8;

/** People type codes over from a message, so case, spaces and dashes don't matter. */
export function cleanCode(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const code = v.toUpperCase().replace(/[\s-]/g, "");
  return code.length === CODE_LENGTH && [...code].every((letter) => CODE_LETTERS.includes(letter)) ? code : null;
}

export const cleanGroupName = (v: unknown) => cleanName(v);

export function cleanYears(v: unknown): Record<string, Scores> | null {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const entries = Object.entries(v);
  if (entries.length === 0 || entries.length > 20) return null;
  const years: Record<string, Scores> = {};
  for (const [key, value] of entries) {
    const year = cleanYear(key);
    const scores = cleanScores(value);
    if (year === null || !scores) return null;
    years[year] = scores;
  }
  return years;
}

export const isNameInUse = ({ members }: Group, name: string, id: string) =>
  [...members].some(([other, member]) => other !== id && member.name.toLowerCase() === name.toLowerCase());

export function rankGroup(code: string, group: Group, year: number, id?: string): GroupBoard {
  const entries = new Map(
    [...group.members].flatMap(([memberId, { name, years, reporters }]): [string, Entry][] =>
      years[year] ? [[memberId, { name, scores: years[year], reporters }]] : [],
    ),
  );
  return { ...rank(entries, year, id), group: { code, name: group.name } };
}
