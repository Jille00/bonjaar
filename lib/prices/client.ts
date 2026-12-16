import type { Problem } from "../respond.ts";
import type { PricePoint } from "../wrapped/types.ts";
import type { SharedPrices } from "./rules.ts";

const PROBLEMS: Partial<Record<Problem, string>> = {
  invalid: "Deze prijzen kunnen we niet gebruiken. Haal je bonnen opnieuw op en probeer het nog eens.",
  busy: "Dat waren veel pogingen. Probeer het over een uur opnieuw.",
  crowd: "Vanaf dit netwerk is vandaag al genoeg gedeeld. Probeer het morgen opnieuw.",
};
const UNAVAILABLE = "De gedeelde prijzen zijn even niet bereikbaar. Probeer het later opnieuw.";

async function call<Result>(query: string, body?: object): Promise<Result> {
  const response = await fetch(`/api/prijzen${query}`, body && {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  const answer = await response?.json().catch(() => null);
  if (!response?.ok) throw new Error(PROBLEMS[answer?.problem as Problem] ?? UNAVAILABLE);
  return answer;
}

export const loadShared = (year: number | null) => call<SharedPrices>(year ? `?year=${year}` : "");

/** A random key makes sure that every month counts once. It differs from the one of the leaderboard. */
type Sharing = { key: string; months: string[] };
const SHARING = "bonjaar:prijzen";

const sharing = (): Sharing | null => {
  try {
    return JSON.parse(localStorage.getItem(SHARING) ?? "null");
  } catch {
    return null;
  }
};

/** The prices of months that this browser didn't share before. */
export function notYetShared(points: PricePoint[]) {
  const months = sharing()?.months ?? [];
  return points.filter(({ month }) => !months.includes(month));
}

export async function sharePrices(year: number, points: PricePoint[]) {
  const key = sharing()?.key ?? crypto.randomUUID();
  // Saved first, so that a lost answer doesn't make someone count twice.
  localStorage.setItem(SHARING, JSON.stringify({ key, months: sharing()?.months ?? [] } satisfies Sharing));
  const { months } = await call<{ months: string[] }>("", { key, year, points });
  localStorage.setItem(SHARING, JSON.stringify({ key, months } satisfies Sharing));
}
