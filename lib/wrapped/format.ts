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
