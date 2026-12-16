import assert from "node:assert/strict";
import { test } from "node:test";
import { comparePrices, pricesToShare, reportPrices, type PriceSeries } from "./prices.ts";
import { samplePayload } from "./sample.ts";
import type { Receipt } from "./types.ts";

const close = (a: number | undefined, b: number) => assert.ok(a !== undefined && Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const line = (id: number, amount: number, quantity = 1, category: string | null = null) => ({ id, name: `P${id}`, quantity, amount, category });
const receipt = (date: string, products: Receipt["products"]): Receipt => ({ date, total: 10, discount: 0, products });
const series = (points: [string, number][], weight = 1, category: string | null = null): PriceSeries => ({
  name: "P", category, weight, points: points.map(([month, cents]) => ({ month, cents })),
});

test("follows one basket across months and years, also when products come and go", () => {
  const steady = Array.from({ length: 4 }, () => series([["2025-11", 100], ["2026-02", 100]]));
  const report = reportPrices([...steady, series([["2025-11", 100], ["2026-01", 150]])]);
  assert.deepEqual(report?.months.map(({ month }) => month), ["2025-11", "2025-12", "2026-01", "2026-02"]);
  // The last product stops in January, and its disappearance doesn't make the basket cheaper.
  [1, 1, 1.1, 1.1].forEach((index, i) => close(report?.months[i].index, index));
  close(report?.change, 0.1);
});

test("a product that starts later only counts from then on", () => {
  const steady = Array.from({ length: 4 }, () => series([["2026-01", 100], ["2026-04", 200]]));
  const late = series([["2026-04", 900], ["2026-05", 900]]);
  close(reportPrices([...steady, late])?.change, 1);
});

test("needs at least five products", () => {
  assert.equal(reportPrices(Array.from({ length: 4 }, () => series([["2026-01", 100], ["2026-04", 200]]))), null);
  assert.equal(comparePrices([]), null);
});

test("adds up what the changes cost, per product bought", () => {
  const receipts = ["2026-01", "2026-03", "2026-05", "2026-07"].map((month, i) =>
    receipt(`${month}-10T12:00:00Z`, [
      line(1, i < 2 ? 2 : 3, 2, "Zuivel, eieren/Melk"), line(2, 1, 1, "Zuivel, eieren/Kaas"), line(3, 1, 1, "Zuivel, eieren"),
      line(4, 1), line(5, 1),
    ]),
  );
  const report = comparePrices(receipts);
  // Two pieces on two receipts, each 50 cents more.
  close(report?.extra ?? undefined, 2);
  assert.deepEqual(report?.items[0], { name: "P1", from: 1, to: 1.5, since: "2026-01", until: "2026-07" });
  assert.deepEqual(report?.categories.map(({ name, products }) => [name, products]), [["Zuivel, eieren", 3]]);
  close(report?.categories[0].change, 1 / 4);
});

test("shares one price per product and month, without the current month or loose weight", () => {
  const shared = pricesToShare([
    receipt("2026-11-20T12:00:00Z", [line(1, 3, 2, "Zuivel, eieren/Melk"), line(2, 1.234, 0.5), line(0, 1)]),
    receipt("2026-11-02T12:00:00Z", [line(1, 1.4), { ...line(3, 1), name: "Statiegeld" }]),
    receipt("2026-12-02T12:00:00Z", [line(1, 1.6)]),
  ], "2026-12-16T12:00:00Z");
  assert.deepEqual(shared, [{ id: 1, name: "P1", category: "Zuivel, eieren", month: "2026-11", cents: 150 }]);
});

test("the example has a price report", () => {
  const report = comparePrices(samplePayload().receipts);
  assert.ok(report && report.items.length > 10 && report.months.length === 12);
});
