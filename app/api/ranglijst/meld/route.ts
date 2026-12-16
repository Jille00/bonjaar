import { mayWrite, visitorOf } from "@/lib/database";
import { cleanYear } from "@/lib/leaderboard/rules";
import { readYear, saveEntry } from "@/lib/leaderboard/store";
import { fail, guarded } from "@/lib/respond";

/** Reports a name. Everyone counts once per name. */
export const POST = guarded(async (request) => {
  const body = await request.json().catch(() => null);
  const year = cleanYear(body?.year);
  if (year === null || typeof body?.id !== "string") return fail("invalid", 400);
  const visitor = visitorOf(request);
  if (!(await mayWrite(visitor))) return fail("busy", 429);
  const entry = (await readYear(year)).get(body.id);
  if (entry && !entry.reporters.includes(visitor)) {
    await saveEntry(year, body.id, { ...entry, reporters: [...entry.reporters, visitor] });
  }
  return Response.json({ reported: true });
});
