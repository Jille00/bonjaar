export const euro = (amount: number) =>
  amount.toLocaleString("nl-NL", { style: "currency", currency: "EUR" });

export const wholeEuro = (amount: number) =>
  amount.toLocaleString("nl-NL", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  });

export const percent = (share: number) => `${Math.round(share * 100)}%`;

export const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("nl-NL", {
    day: "numeric",
    month: "long",
    timeZone: "Europe/Amsterdam",
  }).format(new Date(iso));

/** "2026-03" becomes "maart 2026", or "mrt" when short. */
export const monthName = (month: string, short = false) =>
  new Intl.DateTimeFormat("nl-NL", { month: short ? "short" : "long", year: short ? undefined : "numeric", timeZone: "UTC" })
    .format(new Date(`${month}-15T12:00:00Z`));

const decimal = (value: number) => value.toLocaleString("nl-NL", { maximumFractionDigits: 1 });

export const signedPercent = (change: number) => {
  const size = decimal(Math.abs(change * 100));
  return size === "0" ? "0%" : `${change > 0 ? "+" : "−"}${size}%`;
};

/** Such as "Je vaste boodschappen werden 3,1% duurder". */
export function priceHeadline(subject: string, change: number) {
  const size = decimal(Math.abs(change * 100));
  return size === "0" ? `${subject} bleven even duur` : `${subject} werden ${size}% ${change > 0 ? "duurder" : "goedkoper"}`;
}
