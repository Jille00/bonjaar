import { randomInt } from "node:crypto";
import { redis, updateField } from "../database.ts";
import { CODE_LENGTH, CODE_LETTERS, type Group, type Member } from "./rules.ts";

// One Redis hash per group: the name of the group, and a field per member.
const groupKey = (code: string) => `groep:${code}`;
const NAME = "#naam";
/** Groups that nobody uses anymore disappear by themselves. */
const KEEP_S = 400 * 86_400;

const newCode = () =>
  Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");

// Runs as one step, so that a group can't stay behind without an end date.
const CREATE = `
if redis.call("HSETNX", KEYS[1], ARGV[1], ARGV[2]) == 0 then return 0 end
return redis.call("EXPIRE", KEYS[1], ARGV[3])`;

export async function createGroup(name: string): Promise<string> {
  for (;;) {
    const code = newCode();
    if ((await redis<number>("EVAL", CREATE, 1, groupKey(code), NAME, name, KEEP_S)) === 1) return code;
  }
}

export async function readGroup(code: string): Promise<Group | null> {
  const flat = (await redis<string[] | null>("HGETALL", groupKey(code))) ?? [];
  const group: Group = { name: "", members: new Map() };
  for (let i = 0; i < flat.length; i += 2) {
    if (flat[i] === NAME) group.name = flat[i + 1];
    else group.members.set(flat[i], JSON.parse(flat[i + 1]));
  }
  return group.name ? group : null;
}

/** Returns null when nothing changed, for example because the group is gone. */
export async function updateMember(code: string, id: string, change: (current: Member | null) => Member | null) {
  const member = await updateField(groupKey(code), id, change, NAME);
  if (member) await redis("EXPIRE", groupKey(code), KEEP_S);
  return member;
}

// Runs as one step, so that nobody can join a group while it's being deleted.
const REMOVE = `
redis.call("HDEL", KEYS[1], ARGV[1])
if redis.call("HLEN", KEYS[1]) <= 1 then redis.call("DEL", KEYS[1]) end
return 1`;

/** The last one to leave takes the group along. */
export const removeMember = (code: string, id: string) => redis<number>("EVAL", REMOVE, 1, groupKey(code), id);
