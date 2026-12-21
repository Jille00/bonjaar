import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanPoints, fieldOf, MAX_PER_MONTH, reportShared, type Counts } from "./rules.ts";

const now = new Date("2026-12-16T12:00:00Z");
const point = (extra: object = {}) => ({ id: 1, name: "Halfvolle melk", category: "Zuivel, eieren", month: "2026-03", cents: 129, ...extra });

test("only accepts plain prices of finished months in the given year", () => {
  assert.deepEqual(cleanPoints([point()], 2026, now), [point()]);
  const odd = [
    point({ month: "2026-12" }), point({ month: "2025-03" }), point({ month: "2026-13" }), point({ id: 0 }),
    point({ cents: 1.5 }), point({ cents: 99_999 }), point({ name: "a|b" }), point({ name: "Kijk op www.example" }),
    point({ name: "<b>melk</b>" }), point({ name: "Kutmelk" }), null, "melk",
  ];
  assert.equal(cleanPoints(odd, 2026, now), null);
  assert.equal(cleanPoints({}, 2026, now), null);
  assert.equal(cleanPoints([point(), point({ cents: 135 })], 2026, now)?.length, 1);
});

test("keeps ordinary product names that look like blocked words", () => {
  for (const name of ["Witte druiven & grapefruit", "AH Crème fraîche 30+", "Cateringpakket", "7UP Free 1,5 l"]) {
    assert.equal(cleanPoints([point({ name })], 2026, now)?.[0].name, name);
  }
});

const counts = (...rows: [id: number, month: string, cents: number, people: number, name?: string][]): Counts =>
  new Map(rows.map(([id, month, cents, people, name = `Product ${id}`]) => [fieldOf({ id, month, cents, name, category: null }), people]));
const steady = [1, 2, 3, 4].flatMap((id): [number, string, number, number][] => [[id, "2026-01", 100, 3], [id, "2026-06", 100, 3]]);

test("shows a price only when enough people agree on it", () => {
  const up = (people: number) => reportShared(counts(...steady, [5, "2026-01", 100, people], [5, "2026-06", 150, people]));
  assert.equal(up(2), null);
  assert.equal(up(3)?.items.length, 5);
  assert.ok(Math.abs((up(3)?.change ?? 0) - 0.1) < 1e-9);
  // By weight: everyone paid something else.
  const loose = counts(...steady, ...[110, 120, 130].flatMap((c): [number, string, number, number][] => [[5, "2026-01", c, 3], [5, "2026-06", c, 3]]));
  assert.equal(reportShared(loose), null);
});

test("a made-up price or name loses from what most people saw", () => {
  const report = reportShared(counts(
    ...steady, [5, "2026-01", 100, 4], [5, "2026-06", 110, 4],
    [5, "2026-06", 1, 2], ...["02", "03", "04", "05"].map((m): [number, string, number, number, string] => [5, `2026-${m}`, 1, 2, "Nep"]),
  ));
  const { points, ...item } = report!.items[0];
  assert.deepEqual(item, { name: "Product 5", from: 1, to: 1.1, since: "2026-01", until: "2026-06" });
  assert.deepEqual(points, [{ month: "2026-01", cents: 100 }, { month: "2026-06", cents: 110 }]);
});

test("keeps at most a month's worth of products per month", () => {
  const many = (month: string) => Array.from({ length: MAX_PER_MONTH + 10 }, (_, i) => point({ id: i + 1, month }));
  assert.equal(cleanPoints([...many("2026-03"), ...many("2026-04")], 2026, now)?.length, 2 * MAX_PER_MONTH);
});
