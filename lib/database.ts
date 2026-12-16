import { createHash, createHmac } from "node:crypto";

/** One command to Upstash Redis, over HTTP. */
export async function redis<Result>(...command: (string | number)[]): Promise<Result> {
  const { KV_REST_API_URL: url, KV_REST_API_TOKEN: token } = process.env;
  if (!url || !token) throw new Error("The database is not set up");
  const response = await fetch(url, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: JSON.stringify(command),
  });
  if (!response.ok) throw new Error(`The database answered ${response.status}`);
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

const HOUR_S = 3600;

/** Counts an action of one visitor, and says if it still fits within the limit. */
export async function withinLimit(name: string, visitor: string, limit: number, hours = 1) {
  const key = `limiet:${name}:${visitor}:${Math.floor(Date.now() / 1000 / HOUR_S / hours)}`;
  const count = await redis<number>("INCR", key);
  if (count === 1) await redis("EXPIRE", key, HOUR_S * hours);
  return count <= limit;
}

export const mayWrite = (visitor: string) => withinLimit("uur", visitor, 30);
