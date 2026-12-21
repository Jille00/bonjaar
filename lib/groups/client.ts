import { call, hideReported, read } from "../leaderboard/client.ts";
import type { Scores } from "../leaderboard/rules.ts";
import type { GroupBoard } from "./rules.ts";

/** Whoever has the key can change or remove the member, so it stays in this browser. */
type SavedGroup = { code: string; group: string; id: string; name: string; sent: string };
type Saved = { key: string; groups: SavedGroup[] };
const GROUPS = "bonjaar:groepen";

const saved = () => read<Saved>(GROUPS) ?? { key: crypto.randomUUID(), groups: [] };
const save = (value: Saved) => localStorage.setItem(GROUPS, JSON.stringify(value));

export const myGroups = () => read<Saved>(GROUPS)?.groups ?? [];
export const myPlaceIn = (code: string) => myGroups().find((group) => group.code === code);

export const inviteLink = (code: string) => `${window.location.origin}/ranglijst?groep=${code}`;

export function loadGroup(code: string, year: number) {
  const params = new URLSearchParams({ code, year: String(year) });
  const id = myPlaceIn(code)?.id;
  if (id) params.set("id", id);
  return call<GroupBoard>("GET", `groepen?${params}`);
}

/** Joins the group with this code, or makes a new one with this name. */
export async function joinGroup(
  target: { code: string } | { groupName: string },
  name: string,
  year: number,
  years: Record<string, Scores>,
) {
  const { key, groups } = saved();
  // Saved first, so that a lost answer doesn't leave someone behind in the group without a key.
  save({ key, groups });
  const { id, ...board } = await call<GroupBoard & { id: string }>("POST", "groepen", { key, name, year, years, ...target });
  const { code, name: group } = board.group;
  save({ key, groups: [...groups.filter((other) => other.code !== code), { code, group, id, name, sent: JSON.stringify(years) }] });
  return board;
}

/** People agreed to this when they joined, so that the group never looks at old scores. */
export async function refreshGroup(code: string, year: number, scores: Scores) {
  const place = myPlaceIn(code);
  const years = { [year]: scores };
  if (place && place.sent !== JSON.stringify(years)) await joinGroup({ code }, place.name, year, years);
}

export async function leaveGroup(code: string) {
  const { key, groups } = saved();
  await call("DELETE", "groepen", { key, code });
  save({ key, groups: groups.filter((group) => group.code !== code) });
}

export async function reportMember(code: string, id: string) {
  await call("PATCH", "groepen", { code, id });
  hideReported(id);
}
