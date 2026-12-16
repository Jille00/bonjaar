import assert from "node:assert/strict";
import { test } from "node:test";
import { isWrappedPayload } from "./payload.ts";
import { samplePayload } from "./sample.ts";
import { computeStats, dutchTime } from "./stats.ts";
import type { Receipt, WrappedPayload } from "./types.ts";

const receipt = (date: string, extra: Partial<Receipt> = {}): Receipt => ({
  date, total: 10, discount: 0, products: [], ...extra,
});
const payload = (receipts: Receipt[], extra: Partial<WrappedPayload> = {}): WrappedPayload => ({
  version: 1, year: 2026, missing: 0, historyStart: null, previous: [], receipts, ...extra,
});
const milk = { id: 1, name: "Melk", quantity: 2, amount: 2.5, category: "Zuivel, eieren/Melk" };

test("uses the Dutch clock in winter and summer", () => {
  assert.equal(dutchTime("2026-12-15T08:42:00.000Z").hour, 9);
  assert.equal(dutchTime("2026-07-08T15:53:00.000Z").hour, 17);
  assert.equal(dutchTime("2026-12-15T08:42:00.000Z").weekday, 1);
});

test("assigns a receipt just after midnight on 1 January to the new year", () => {
  assert.equal(computeStats(payload([receipt("2025-12-31T23:30:00.000Z")]))?.visits, 1);
  assert.equal(computeStats(payload([receipt("2026-12-31T23:30:00.000Z")])), null);
});

test("returns null without receipts", () => {
  assert.equal(computeStats(payload([])), null);
});

test("adds up products and leaves out bags and deposits", () => {
  const stats = computeStats(payload([
    receipt("2026-03-02T12:00:00Z", { products: [milk, { ...milk, id: 2, name: "Statiegeld", quantity: 9 }] }),
    receipt("2026-03-03T12:00:00Z", { products: [milk, { ...milk, id: 3, name: "Papieren tas", quantity: 9 }] }),
  ]));
  assert.deepEqual(stats?.topProducts, [{ name: "Melk", quantity: 4 }]);
  assert.deepEqual(stats?.categories, [{ name: "Zuivel, eieren", share: 1 }]);
});

test("leaves out loyalty stamps and keeps products without an id apart", () => {
  const products = [
    { ...milk, id: 9, name: "GLAZENZEGEL", quantity: 50 },
    { ...milk, id: 0, name: "Kaas", quantity: 3 },
    { ...milk, id: 0, name: "Brood", quantity: 1 },
  ];
  const stats = computeStats(payload([receipt("2026-03-02T12:00:00Z", { products })]));
  assert.deepEqual(stats?.topProducts, [{ name: "Kaas", quantity: 3 }, { name: "Brood", quantity: 1 }]);
});

test("hides categories when most products are unknown", () => {
  const unknown = { ...milk, id: 2, amount: 50, category: null };
  assert.deepEqual(computeStats(payload([receipt("2026-03-02T12:00:00Z", { products: [milk, unknown] })]))?.categories, []);
});

test("measures savings against the price before discount", () => {
  const stats = computeStats(payload([receipt("2026-03-02T12:00:00Z", { total: 80, discount: -20 })]));
  assert.equal(stats?.saved, 20);
  assert.equal(stats?.savedShare, 0.2);
});

test("compares with the same period of a complete last year only", () => {
  const receipts = [receipt("2026-03-01T12:00:00Z"), receipt("2026-03-02T12:00:00Z")];
  const previous = [{ date: "2025-02-01T12:00:00Z", total: 5 }, { date: "2025-11-01T12:00:00Z", total: 5 }];
  assert.equal(computeStats(payload(receipts, { previous, historyStart: "2024-09-18T12:00:00Z" }))?.visitsChange, 1);
  assert.equal(computeStats(payload(receipts, { previous, historyStart: "2025-02-01T12:00:00Z" }))?.visitsChange, null);
});

test("accepts valid payloads and rejects malformed ones", () => {
  assert.equal(isWrappedPayload(samplePayload()), true);
  assert.equal(isWrappedPayload(null), false);
  assert.equal(isWrappedPayload({ ...samplePayload(), receipts: [{ date: "x" }] }), false);
});
