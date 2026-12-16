import { createHash, createHmac } from "node:crypto";
import type { Entry } from "./rules.ts";

// One Redis hash per year, reached over HTTP. Every view reads the whole year, which is fine up to
// some ten thousand people. After that, use sorted sets.
const yearKey = (year: number) => `ranglijst:${year}`;
const WRITES_PER_HOUR = 30;

async function redis<Result>(...command: (string | number)[]): Promise<Result> {
  const { KV_REST_API_URL: url, KV_REST_API_TOKEN: token } = process.env;
  if (!url || !token) throw new Error("The leaderboard database is not set up");
  const response = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(command),
  });
  if (!response.ok) throw new Error(`The leaderboard database answered ${response.status}`);
  return (await response.json()).result;
}

export const idOf = (key: string) =>
  createHash("sha256").update(key.toLowerCase()).digest("hex").slice(0, 20);

/** A stand-in for the visitor's IP address, which itself is never saved. */
export const visitorOf = (request: Request) =>
  createHmac("sha256", process.env.KV_REST_API_TOKEN ?? "")
    .update(request.headers.get("x-real-ip") ?? "")
    .digest("hex")
    .slice(0, 20);

export async function mayWrite(visitor: string) {
  const key = `limiet:${visitor}:${Math.floor(Date.now() / 3_600_000)}`;
  const writes = await redis<number>("INCR", key);
  if (writes === 1) await redis("EXPIRE", key, 3600);
  return writes <= WRITES_PER_HOUR;
}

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
