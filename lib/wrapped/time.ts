export const DAY_MS = 86_400_000;

const clock = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Amsterdam",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

/** Calendar parts on the Dutch clock, whatever timezone the viewer is in. */
export function dutchTime(iso: string) {
  const parts = Object.fromEntries(
    clock.formatToParts(new Date(iso)).map((p) => [p.type, Number(p.value)]),
  );
  const day = Date.UTC(parts.year, parts.month - 1, parts.day);
  return {
    year: parts.year,
    month: parts.month - 1,
    /** Such as 301 for 1 March. Unlike dayOfYear, the same in leap years. */
    monthDay: parts.month * 100 + parts.day,
    hour: parts.hour,
    /** Monday is 0. */
    weekday: (new Date(day).getUTCDay() + 6) % 7,
    dayOfYear: Math.round((day - Date.UTC(parts.year, 0, 1)) / DAY_MS) + 1,
  };
}

/** Such as "2026-03", which also sorts by date. */
export function dutchMonth(iso: string) {
  const { year, month } = dutchTime(iso);
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}
