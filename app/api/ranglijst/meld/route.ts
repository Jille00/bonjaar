import { mayWrite, visitorOf } from "@/lib/database";
import { cleanYear, isId, withReport } from "@/lib/leaderboard/rules";
import { updateEntry } from "@/lib/leaderboard/store";
import { fail, guarded } from "@/lib/respond";

/** Reports a name. Everyone counts once per name. */
export const POST = guarded(async (request) => {
  const body = await request.json().catch(() => null);
  const year = cleanYear(body?.year);
  if (year === null || !isId(body?.id)) return fail("invalid", 400);
  const visitor = visitorOf(request);
  if (!(await mayWrite(visitor))) return fail("busy", 429);
  await updateEntry(year, body.id, (current) => withReport(current, visitor));
  return Response.json({ reported: true });
});
