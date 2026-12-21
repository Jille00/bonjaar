import { createHash, createHmac, randomUUID } from "node:crypto";

const TIMEOUT_MS = 10_000;

/** One command to Upstash Redis, over HTTP. */
export async function redis<Result>(...command: (string | number)[]): Promise<Result> {
  const { KV_REST_API_URL: url, KV_REST_API_TOKEN: token } = process.env;
  if (!url || !token) throw new Error("The database is not set up");
  const response = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`The database answered ${response.status}`);
  return (await response.json()).result;
}

// Runs as one step, so it never brings back something that was deleted in the meantime.
const SWAP = `
if ARGV[4] ~= "" and redis.call("HEXISTS", KEYS[1], ARGV[4]) == 0 then return -1 end
if (redis.call("HGET", KEYS[1], ARGV[1]) or "") ~= ARGV[2] then return 0 end
redis.call("HSET", KEYS[1], ARGV[1], ARGV[3])
return 1`;
const TRIES = 5;

/**
 * Changes one JSON field of a hash. `change` gets the latest value and can run again when someone else
 * was faster. Returns null when `change` does, or when the hash doesn't have the `required` field.
 */
export async function updateField<Value>(
  key: string,
  field: string,
  change: (current: Value | null) => Value | null,
  required = "",
): Promise<Value | null> {
  for (let i = 0; i < TRIES; i++) {
    const before = await redis<string | null>("HGET", key, field);
    const value = change(before === null ? null : JSON.parse(before));
    if (value === null) return null;
    const swapped = await redis<number>("EVAL", SWAP, 1, key, field, before ?? "", JSON.stringify(value), required);
    if (swapped === 1) return value;
    if (swapped === -1) return null;
  }
  throw new Error("The database stayed busy");
}

export const idOf = (key: string) =>
  createHash("sha256").update(key.toLowerCase()).digest("hex").slice(0, 20);

/**
 * The part of an IP address that belongs to one connection. With IPv6 that is the first half: every
 * connection has billions of addresses, so counting those separately would limit nobody.
 */
export function networkOf(ip: string) {
  const old = /^::ffff:(\d+(?:\.\d+){3})$/i.exec(ip);
  if (old) return old[1];
  if (!ip.includes(":")) return ip;
  const [start, end] = ip.split("::").map((part) => (part ? part.split(":") : []));
  const groups = end ? [...start, ...Array<string>(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end] : start;
  return groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(":");
}

/** A stand-in for the visitor's IP address, which itself is never saved. */
export const visitorOf = (request: Request) =>
  createHmac("sha256", process.env.KV_REST_API_TOKEN ?? "")
    .update(networkOf(request.headers.get("x-real-ip") ?? ""))
    .digest("hex")
    .slice(0, 20);

const HOUR_MS = 3_600_000;

// Keeps the time of every action, so the limit holds for any period and not per day on the clock.
const COUNT = `
redis.call("ZREMRANGEBYSCORE", KEYS[1], "-inf", ARGV[1] - ARGV[2])
if redis.call("ZCARD", KEYS[1]) >= tonumber(ARGV[3]) then return 0 end
redis.call("ZADD", KEYS[1], ARGV[1], ARGV[4])
redis.call("PEXPIRE", KEYS[1], ARGV[2])
return 1`;

/** Counts an action of one visitor, if it still fits within the limit for the past hours. */
export async function withinLimit(name: string, visitor: string, limit: number, hours = 1) {
  const key = `limiet:${name}:${visitor}`;
  return (await redis<number>("EVAL", COUNT, 1, key, Date.now(), hours * HOUR_MS, limit, randomUUID())) === 1;
}

export const mayWrite = (visitor: string) => withinLimit("uur", visitor, 30);
/** For reading and for leaving, which should still work for someone who can't write for a while. */
export const mayRead = (visitor: string) => withinLimit("lezen", visitor, 600);

/**
 * Keeps a name for one person while it's being saved, so that two people can't take it at the same
 * moment. Check after this whether someone already has it.
 */
export async function claimName(list: string, name: string, id: string) {
  const key = `naam:${list}:${name.toLowerCase()}`;
  return (
    (await redis<string | null>("SET", key, id, "NX", "EX", 10)) !== null ||
    (await redis<string | null>("GET", key)) === id
  );
}
