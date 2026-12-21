import { redis } from "../database.ts";
import type { PricePoint } from "../wrapped/types.ts";
import { fieldOf, yearsOf, type Counts } from "./rules.ts";

// One Redis hash per year with a count per price. Reading a year returns all of it, and Upstash
// answers with 10 MB at most. A full year only counts the prices that it already has, so that nobody
// can make it unreadable by sending made-up products.
const MAX_FIELDS = 50_000;
const yearKey = (year: number) => `prijzen:${year}`;
/** Which months someone already shared, by the hash of a random key. Not connected to any price. */
const SHARED = "prijzen:gedeeld";

// Runs as one step, so two people who share at the same time can't overwrite each other. Reads and
// writes many fields per command, because Upstash limits the number of commands.
const ADD_PRICES = `
if (redis.call("HGET", KEYS[2], ARGV[1]) or "") ~= ARGV[2] then return 0 end
local room = tonumber(ARGV[4]) - redis.call("HLEN", KEYS[1])
for start = 5, #ARGV, 1000 do
  local fields = {}
  for i = start, math.min(start + 999, #ARGV) do fields[#fields + 1] = ARGV[i] end
  local counts = redis.call("HMGET", KEYS[1], unpack(fields))
  local changes = {}
  for i, field in ipairs(fields) do
    if counts[i] or room > 0 then
      if not counts[i] then room = room - 1 end
      changes[#changes + 1] = field
      changes[#changes + 1] = (tonumber(counts[i]) or 0) + 1
    end
  end
  if #changes > 0 then redis.call("HSET", KEYS[1], unpack(changes)) end
end
redis.call("HSET", KEYS[2], ARGV[1], ARGV[3])
return 1`;

export async function sharedMonths(id: string): Promise<string[]> {
  const months = await redis<string | null>("HGET", SHARED, id);
  return months ? months.split(",") : [];
}

/** Returns false when the same person shared something in the meantime. */
export async function addPrices(year: number, id: string, before: string[], points: PricePoint[]) {
  const after = [...new Set([...before, ...points.map(({ month }) => month)])].sort();
  const added = await redis<number>(
    "EVAL", ADD_PRICES, 2, yearKey(year), SHARED, id, before.join(","), after.join(","), MAX_FIELDS, ...points.map(fieldOf),
  );
  return added === 1 ? after : null;
}

// Counted in the database, so that the list of months per person stays there.
const COUNT_PEOPLE = `
local people = 0
for _, months in ipairs(redis.call("HVALS", KEYS[1])) do
  if string.find(months, ARGV[1] .. "-", 1, true) then people = people + 1 end
end
return people`;

export async function readPrices(year: number | null): Promise<{ people: number; counts: Counts }> {
  const [people, ...years] = await Promise.all([
    year ? redis<number>("EVAL", COUNT_PEOPLE, 1, SHARED, year) : redis<number>("HLEN", SHARED),
    ...yearsOf(year).map((y) => redis<string[]>("HGETALL", yearKey(y))),
  ]);
  const counts: Counts = new Map();
  for (const flat of years) {
    for (let i = 0; i < flat.length; i += 2) counts.set(flat[i], Number(flat[i + 1]));
  }
  return { people, counts };
}
