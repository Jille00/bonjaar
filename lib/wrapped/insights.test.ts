import assert from "node:assert/strict";
import { test } from "node:test";
import { summarizePurchases } from "./insights.ts";
import { samplePayload } from "./sample.ts";
import type { Receipt } from "./types.ts";

const close = (a: number | undefined, b: number) => assert.ok(a !== undefined && Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const line = (id: number, name: string, amount: number, quantity = 1, category: string | null = null) => ({ id, name, quantity, amount, category });
const receipt = (date: string, total: number, products: Receipt["products"], postalCode = "1234 ab"): Receipt => ({
  date, total, discount: 1, store: { street: "DORPSSTRAAT", city: "ERGENS", postalCode }, products,
});

const receipts = [
  receipt("2026-01-10T10:00:00Z", 10, [
    line(1, "AH Biologisch melk", 2, 2, "Zuivel, eieren/Melk"),
    line(2, "Bananen", 1.5, 0.8, "Fruit"),
    line(3, "AH TASJE", 0.5, 2),
    line(4, "STATIEGELD", 0.3, 2),
    line(0, "Losse bloem", 1),
  ]),
  receipt("2026-03-02T10:00:00Z", 6, [line(1, "AH Biologisch melk", 1, 1, "Zuivel, eieren/Melk"), line(5, "Koopzegels", 5)], "1234AB"),
];

test("lists every product, month, shelf and store", () => {
  const all = summarizePurchases(receipts);
  assert.deepEqual(all.products.map((p) => [p.name, p.quantity, p.receipts]), [
    ["AH Biologisch melk", 3, 2], ["Bananen", 1, 1], ["Losse bloem", 1, 1],
  ]);
  assert.equal(all.products[0].first, "2026-01-10T10:00:00Z");
  assert.equal(all.products[0].last, "2026-03-02T10:00:00Z");
  assert.deepEqual(all.months, [{ month: "2026-01", spent: 10, visits: 1 }, { month: "2026-03", spent: 6, visits: 1 }]);
  assert.deepEqual(all.categories.map((c) => c.name), ["Zuivel, eieren", "Fruit"]);
  close(all.categories[0].share, 3 / 5.5);
  close(all.uncategorized, 1);
  // The same store, written in two ways.
  assert.deepEqual(all.stores, [{ street: "Dorpsstraat", city: "Ergens", spent: 16, visits: 2 }]);
  assert.equal(all.visits, 2);
  assert.equal(all.spent, 16);
  assert.equal(all.saved, 2);
});

test("counts bags, deposit and organic products apart", () => {
  const all = summarizePurchases(receipts);
  assert.deepEqual(all.bags, { count: 2, spent: 0.5 });
  close(all.deposit, 0.3);
  assert.equal(all.organic?.products, 1);
  close(all.organic?.share, 3 / 5);
  close(all.organic?.spentShare, 3 / 5.5);
});

test("works without receipts and with the example", () => {
  assert.equal(summarizePurchases([]).organic, null);
  const example = summarizePurchases(samplePayload().receipts);
  close(example.categories.reduce((all, c) => all + c.share, 0), 1);
  assert.ok(example.products.length > 10);
});
