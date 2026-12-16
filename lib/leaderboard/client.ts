import { percent } from "../wrapped/format.ts";
import type { Problem } from "../respond.ts";
import { BOARDS, type Board, type Leaderboard, type Scores } from "./rules.ts";

export { BOARDS };

export const BOARD_LABELS: Record<Board, string> = {
  visits: "Aan de kassa",
  stores: "Winkels",
  savedShare: "Korting",
  uniqueProducts: "Producten",
};

export const formatScore = (board: Board, score: number) => {
  if (board === "savedShare") return percent(score);
  const unit = { visits: "keer", stores: score === 1 ? "winkel" : "winkels", uniqueProducts: score === 1 ? "soort" : "soorten" }[board];
  return `${score.toLocaleString("nl-NL")} ${unit}`;
};

export const PROBLEMS: Record<Exclude<Problem, "crowd">, string> = {
  invalid: "Deze scores kunnen we niet plaatsen. Haal je bonnen opnieuw op en probeer het nog eens.",
  name: "Deze naam kan niet. Gebruik 2 tot 20 letters, cijfers of spaties, en houd het netjes.",
  taken: "Deze naam is al bezet. Kies een andere.",
  busy: "Dat waren veel pogingen. Probeer het over een uur opnieuw.",
  unavailable: "De ranglijst is even niet bereikbaar. Probeer het later opnieuw.",
};

async function call<Result>(method: string, path: string, body?: object): Promise<Result> {
  const response = await fetch(`/api/ranglijst${path}`, {
    method,
    headers: body && { "content-type": "application/json" },
    body: body && JSON.stringify(body),
  }).catch(() => null);
  const answer = await response?.json().catch(() => null);
  if (!response?.ok) throw new Error(PROBLEMS[answer?.problem as keyof typeof PROBLEMS] ?? PROBLEMS.unavailable);
  return answer;
}

/** Whoever has the key can change or remove the entry, so it stays in this browser. */
type Membership = { key: string; id: string; name: string };
const MEMBERSHIP = "bonjaar:ranglijst";
const REPORTED = "bonjaar:gemeld";

const read = <Value>(key: string): Value | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};

export const membership = () => read<Membership>(MEMBERSHIP);
export const reportedIds = () => read<string[]>(REPORTED) ?? [];

export function loadLeaderboard(year?: number) {
  const params = new URLSearchParams();
  if (year) params.set("year", String(year));
  const id = membership()?.id;
  if (id) params.set("id", id);
  return call<Leaderboard>("GET", `?${params}`);
}

export async function join(year: number, name: string, scores: Scores) {
  const key = membership()?.key ?? crypto.randomUUID();
  const { id, ...leaderboard } = await call<Leaderboard & { id: string }>("POST", "", { key, year, name, scores });
  localStorage.setItem(MEMBERSHIP, JSON.stringify({ key, id, name } satisfies Membership));
  return leaderboard;
}

export async function leave() {
  const key = membership()?.key;
  if (key) await call("DELETE", "", { key });
  localStorage.removeItem(MEMBERSHIP);
}

/** The name disappears for the person who reports it right away. */
export async function report(year: number, id: string) {
  await call("POST", "/meld", { year, id });
  localStorage.setItem(REPORTED, JSON.stringify([...reportedIds(), id]));
}
