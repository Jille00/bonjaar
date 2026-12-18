import assert from "node:assert/strict";
import { test } from "node:test";
import { isWrappedPayload } from "./payload.ts";
import { samplePayload } from "./sample.ts";
import { computeStats } from "./stats.ts";
import { dutchTime } from "./time.ts";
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

test("counts a product sold by weight once per line", () => {
  const cheese = (quantity: number) => ({ ...milk, id: 4, name: "Kaas", quantity });
  const products = [cheese(0.1), cheese(0.645), cheese(1.234), milk];
  const stats = computeStats(payload([receipt("2026-03-02T12:00:00Z", { products })]));
  assert.deepEqual(stats?.topProducts, [{ name: "Kaas", quantity: 3 }, { name: "Melk", quantity: 2 }]);
});

test("uses one rule for a complete last year", () => {
  const extra = { previous: [{ date: "2025-02-01T12:00:00Z", total: 5 }], historyStart: "2025-01-10T12:00:00Z" };
  const stats = computeStats(payload([receipt("2026-03-01T12:00:00Z")], extra));
  assert.deepEqual(stats?.comparison?.visits, [1, 1]);
  assert.equal(stats?.visitsChange, 0);
});

test("accepts valid payloads and rejects malformed ones", () => {
  assert.equal(isWrappedPayload(samplePayload()), true);
  assert.equal(isWrappedPayload(null), false);
  assert.equal(isWrappedPayload({ ...samplePayload(), receipts: [{ date: "x" }] }), false);
});

test("counts stores and puts the known ones on the map", () => {
  const utrecht = { street: "HÄNDELSTRAAT", city: "UTRECHT", postalCode: "3533 gh" };
  const closed = { street: "Oude Plein", city: "Utrecht", postalCode: "0000XX" };
  const stores = computeStats(payload([
    receipt("2026-03-02T12:00:00Z", { store: utrecht }),
    receipt("2026-03-03T12:00:00Z", { store: { ...utrecht, postalCode: "3533GH" } }),
    receipt("2026-03-04T12:00:00Z", { store: closed }),
    receipt("2026-03-05T12:00:00Z"),
  ]))?.stores;
  assert.equal(stores?.count, 2);
  assert.deepEqual(stores?.favorite, { street: "Händelstraat", city: "Utrecht", visits: 2 });
  assert.deepEqual(stores?.dots.map((dot) => dot.visits), [2]);
  assert.equal(stores?.offMap, 1);
  assert.equal(computeStats(payload([receipt("2026-03-02T12:00:00Z")]))?.stores, null);
});

test("compares prices and leaves out products sold by weight", () => {
  const months = [1, 3, 5, 7];
  const line = (id: number, amount: number) => ({ id, name: `P${id}`, quantity: 1, amount, category: null });
  const receipts = months.map((month, i) => receipt(`2026-0${month}-10T12:00:00Z`, {
    products: [
      line(1, i < 2 ? 1 : 1.5), line(2, i < 2 ? 1.6 : 1), line(3, 1), line(4, 1), line(5, 1),
      line(6, 3 + i * 0.37),
    ],
  }));
  const prices = computeStats(payload(receipts))?.prices;
  assert.equal(prices?.products, 5);
  assert.deepEqual(prices?.up, { name: "P1", from: 1, to: 1.5 });
  assert.deepEqual(prices?.down, { name: "P2", from: 1.6, to: 1 });
  // From 5.60 to 5.50 for the same basket.
  assert.ok(Math.abs((prices?.change ?? 0) + 0.1 / 5.6) < 1e-9);
  assert.equal(computeStats(payload(receipts.slice(0, 2)))?.prices, null);
});

test("counts bags and the organic share, and leaves out a Nutri-Score share of a few products", () => {
  const payload = samplePayload();
  payload.receipts[0].products.push(
    { id: 900, name: "AH TASJE", quantity: 2, amount: 0.5, category: null },
    { id: 901, name: "AH Biologisch Melk", quantity: 1, amount: 1.2, category: null, icons: ["NUTRISCORE_A"] },
  );
  const choices = computeStats(payload)?.choices;
  assert.equal(choices?.bags, 2);
  assert.ok(choices && choices.organicShare > 0 && choices.organicShare < 0.01);
  assert.equal(choices?.goodScoreShare, null);
});
