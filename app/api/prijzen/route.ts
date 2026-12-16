import { idOf, mayWrite, visitorOf, withinLimit } from "@/lib/database";
import { cleanYear, isKey } from "@/lib/leaderboard/rules";
import { cleanPoints, reportShared, type SharedPrices } from "@/lib/prices/rules";
import { addPrices, readPrices, sharedMonths } from "@/lib/prices/store";
import { fail, guarded } from "@/lib/respond";

/** New people per internet connection per day. One person can't pose as a crowd this way. */
const NEW_PEOPLE_PER_DAY = 2;

/** What happened to the prices that people shared, in one year or in all of them. */
export const GET = guarded(async (request) => {
  const asked = new URL(request.url).searchParams.get("year");
  const year = asked === null ? null : cleanYear(asked);
  if (asked !== null && year === null) return fail("invalid", 400);
  const { people, counts } = await readPrices(year);
  return Response.json({ people, report: reportShared(counts) } satisfies SharedPrices, {
    // The same for everyone and slow to change, so the database is read at most once an hour.
    headers: { "cache-control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400" },
  });
});

/** Adds the prices of one year. Months that this person shared before are skipped. */
export const POST = guarded(async (request) => {
  const body = await request.json().catch(() => null);
  const year = cleanYear(body?.year);
  const points = year === null ? null : cleanPoints(body.points, year);
  if (year === null || !points || !isKey(body?.key)) return fail("invalid", 400);
  const visitor = visitorOf(request);
  if (!(await mayWrite(visitor))) return fail("busy", 429);

  const id = idOf(body.key);
  const before = await sharedMonths(id);
  const fresh = points.filter(({ month }) => !before.includes(month));
  if (fresh.length === 0) return Response.json({ months: before });
  if (before.length === 0 && !(await withinLimit("prijzen", visitor, NEW_PEOPLE_PER_DAY, 24))) return fail("crowd", 429);
  const months = await addPrices(year, id, before, fresh);
  return months ? Response.json({ months }) : fail("busy", 429);
});
