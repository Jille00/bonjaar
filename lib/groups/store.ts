import { randomInt } from "node:crypto";
import { redis } from "../database.ts";
import { CODE_LENGTH, CODE_LETTERS, type Group, type Member } from "./rules.ts";

// One Redis hash per group: the name of the group, and a field per member.
const groupKey = (code: string) => `groep:${code}`;
const NAME = "#naam";
/** Groups that nobody uses anymore disappear by themselves. */
const KEEP_S = 400 * 86_400;

const newCode = () =>
  Array.from({ length: CODE_LENGTH }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");

export async function createGroup(name: string): Promise<string> {
  for (;;) {
    const code = newCode();
    if ((await redis<number>("HSETNX", groupKey(code), NAME, name)) === 1) return code;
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

export async function saveMember(code: string, id: string, member: Member) {
  await redis("HSET", groupKey(code), id, JSON.stringify(member));
  await redis("EXPIRE", groupKey(code), KEEP_S);
}

/** The last one to leave takes the group along. */
export async function removeMember(code: string, id: string) {
  await redis("HDEL", groupKey(code), id);
  if ((await redis<number>("HLEN", groupKey(code))) <= 1) await redis("DEL", groupKey(code));
}
