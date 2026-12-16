import { redis } from "../database.ts";
import type { Entry } from "./rules.ts";

// One Redis hash per year, reached over HTTP. Every view reads the whole year, which is fine up to
// some ten thousand people. After that, use sorted sets.
const yearKey = (year: number) => `ranglijst:${year}`;

export async function readYear(year: number): Promise<Map<string, Entry>> {
  const flat = (await redis<string[] | null>("HGETALL", yearKey(year))) ?? [];
  const entries = new Map<string, Entry>();
  for (let i = 0; i < flat.length; i += 2) entries.set(flat[i], JSON.parse(flat[i + 1]));
  return entries;
}

export const saveEntry = (year: number, id: string, entry: Entry) =>
  redis("HSET", yearKey(year), id, JSON.stringify(entry));

export async function removeEverywhere(id: string, lastYear: number) {
  const years = Array.from({ length: lastYear - 2014 }, (_, i) => 2015 + i);
  await Promise.all(years.map((year) => redis("HDEL", yearKey(year), id)));
}
