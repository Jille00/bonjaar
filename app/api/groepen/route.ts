import { claimName, idOf, mayRead, mayWrite, visitorOf, withinLimit } from "@/lib/database";
import {
  cleanCode, cleanGroupName, cleanYears, isNameInUse, MAX_MEMBERS, rankGroup, type Group,
} from "@/lib/groups/rules";
import { createGroup, readGroup, removeMember, updateMember } from "@/lib/groups/store";
import { cleanName, cleanYear, isId, isKey, reportsFor, withReport } from "@/lib/leaderboard/rules";
import { fail, guarded } from "@/lib/respond";

const NEW_GROUPS_PER_DAY = 10;

/** Differs per group, so that nobody can be followed from one group to another or to the public list. */
const memberId = (key: string, code: string) => idOf(`${key}:${code}`);

/** Anyone with the code can see the group. */
export const GET = guarded(async (request) => {
  const params = new URL(request.url).searchParams;
  const year = cleanYear(params.get("year"));
  if (year === null) return fail("invalid", 400);
  if (!(await mayRead(visitorOf(request)))) return fail("busy", 429);
  const code = cleanCode(params.get("code"));
  const group = code && (await readGroup(code));
  if (!group) return fail("group", 404);
  return Response.json(rankGroup(code, group, year, params.get("id") ?? undefined), {
    headers: { "cache-control": "no-store" },
  });
});

/** Joins a group or updates someone's scores in it. Without a code, makes a new group first. */
export const POST = guarded(async (request) => {
  const body = await request.json().catch(() => null);
  const year = cleanYear(body?.year);
  const years = cleanYears(body?.years);
  if (year === null || !years || !isKey(body?.key)) return fail("invalid", 400);
  const name = cleanName(body.name);
  if (!name) return fail("name", 400);
  const isNew = body.code === undefined;
  const groupName = isNew ? cleanGroupName(body.groupName) : null;
  if (isNew && !groupName) return fail("groupName", 400);
  const visitor = visitorOf(request);
  if (!(await mayWrite(visitor))) return fail("busy", 429);
  if (isNew && !(await withinLimit("groepen", visitor, NEW_GROUPS_PER_DAY, 24))) return fail("busy", 429);

  const code = groupName ? await createGroup(groupName) : cleanCode(body.code);
  if (!code) return fail("group", 404);
  const id = memberId(body.key, code);
  const isNameFree = await claimName(`groep:${code}`, name, id);
  const group: Group | null = groupName ? { name: groupName, members: new Map() } : await readGroup(code);
  if (!group) return fail("group", 404);
  if (!group.members.has(id) && group.members.size >= MAX_MEMBERS) return fail("full", 409);
  if (!isNameFree || isNameInUse(group, name, id)) return fail("taken", 409);

  const member = await updateMember(code, id, (current) => ({
    name,
    years: { ...current?.years, ...years },
    ...reportsFor(current, name),
  }));
  // The last member can leave in the meantime, and then the group is gone.
  if (!member) return fail("group", 404);
  group.members.set(id, member);
  return Response.json({ id, ...rankGroup(code, group, year, id) });
});

/** Reports a name. Like on the public list, it's hidden after enough reports. */
export const PATCH = guarded(async (request) => {
  const body = await request.json().catch(() => null);
  const code = cleanCode(body?.code);
  if (!code || !isId(body.id)) return fail("invalid", 400);
  const visitor = visitorOf(request);
  if (!(await mayWrite(visitor))) return fail("busy", 429);
  await updateMember(code, body.id, (current) => withReport(current, visitor));
  return Response.json({ reported: true });
});

/** Leaves a group. */
export const DELETE = guarded(async (request) => {
  const body = await request.json().catch(() => null);
  const code = cleanCode(body?.code);
  if (!code || !isKey(body?.key)) return fail("invalid", 400);
  if (!(await mayRead(visitorOf(request)))) return fail("busy", 429);
  await removeMember(code, memberId(body.key, code));
  return Response.json({ removed: true });
});
