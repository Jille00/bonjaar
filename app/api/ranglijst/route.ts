import { claimName, idOf, mayRead, mayWrite, visitorOf, withinLimit } from "@/lib/database";
import { cleanName, cleanScores, cleanYear, isKey, isNameTaken, rank, reportsFor } from "@/lib/leaderboard/rules";
import { readYear, removeEverywhere, updateEntry } from "@/lib/leaderboard/store";
import { fail, guarded } from "@/lib/respond";

/** Per internet connection. People who already take part can always update their scores. */
const NEW_ENTRIES_PER_DAY = 10;

/** In January people still look back at the year that just ended. */
const defaultYear = () => new Date(Date.now() - 31 * 86_400_000).getUTCFullYear();

/** The boards of one year. With an id, also that person's own places. */
export const GET = guarded(async (request) => {
  const params = new URL(request.url).searchParams;
  const year = cleanYear(params.get("year") ?? defaultYear());
  if (year === null) return fail("invalid", 400);
  if (!(await mayRead(visitorOf(request)))) return fail("busy", 429);
  const id = params.get("id") ?? undefined;
  return Response.json(rank(await readYear(year), year, id), {
    // Without an id it's the same for everyone, so a busy moment doesn't read the whole year every time.
    headers: { "cache-control": id ? "no-store" : "public, max-age=0, s-maxage=30" },
  });
});

/** Joins a year, or updates the name and scores of someone who already joined. */
export const POST = guarded(async (request) => {
  const body = await request.json().catch(() => null);
  const year = cleanYear(body?.year);
  const scores = cleanScores(body?.scores);
  if (year === null || !scores || !isKey(body?.key)) return fail("invalid", 400);
  const name = cleanName(body.name);
  if (!name) return fail("name", 400);
  const visitor = visitorOf(request);
  if (!(await mayWrite(visitor))) return fail("busy", 429);

  const id = idOf(body.key);
  if (!(await claimName(`ranglijst:${year}`, name, id))) return fail("taken", 409);
  const entries = await readYear(year);
  if (isNameTaken(entries, name, id)) return fail("taken", 409);
  if (!entries.has(id) && !(await withinLimit("deelnemers", visitor, NEW_ENTRIES_PER_DAY, 24))) return fail("busy", 429);
  const entry = await updateEntry(year, id, (current) => ({ name, scores, ...reportsFor(current, name) }));
  if (!entry) return fail("unavailable", 503);
  return Response.json({ id, ...rank(entries.set(id, entry), year, id) });
});

/** Removes someone from every year. */
export const DELETE = guarded(async (request) => {
  const body = await request.json().catch(() => null);
  if (!isKey(body?.key)) return fail("invalid", 400);
  if (!(await mayRead(visitorOf(request)))) return fail("busy", 429);
  await removeEverywhere(idOf(body.key), new Date().getUTCFullYear());
  return Response.json({ removed: true });
});
