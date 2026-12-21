import assert from "node:assert/strict";
import { test } from "node:test";
import { packContents, summarizePurchases } from "./insights.ts";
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

test("reads the kilos or liters of a pack", () => {
  close(packContents("ca. 275 g")?.amount, 0.275);
  assert.equal(packContents("ca. 275 g")?.unit, "kilo");
  close(packContents("6 x 330 ml")?.amount, 1.98);
  assert.equal(packContents("1,5 l")?.unit, "liter");
  close(packContents("1,5 l")?.amount, 1.5);
  assert.equal(packContents("per stuk"), null);
  assert.equal(packContents("2 stuks"), null);
  assert.equal(packContents(null), null);
});

test("uses the webshop's labels, brand and pack size", () => {
  const salmon = (date: string, amount: number, id: number, size: string) =>
    receipt(date, amount, [{ ...line(id, "Zalmfilet", amount, 1, "Vis/Zalm"), size, brand: "AH Biologisch", icons: ["NUTRISCORE_A", "ORGANIC"] }]);
  const all = summarizePurchases([
    salmon("2026-01-10T10:00:00Z", 11, 1, "ca. 275 g"),
    salmon("2026-02-10T10:00:00Z", 9.9, 1, "ca. 275 g"),
    salmon("2026-02-12T10:00:00Z", 7, 2, "ca. 175 g"),
    receipt("2026-02-13T10:00:00Z", 3, [
      { ...line(3, "Cola", 2, 2), size: "1 l", brand: "Fris", icons: ["NUTRISCORE_E"] },
      line(4, "Bananen", 1, 0.5),
    ]),
  ]);
  // The same name in two packs stays two products, each with its own size and price per kilo.
  assert.deepEqual(all.products.map((p) => [p.name, p.size, p.history.unit, p.history.approximate]), [
    ["Zalmfilet", "ca. 275 g", "kilo", true], ["Cola", "1 l", "liter", false],
    ["Zalmfilet", "ca. 175 g", "kilo", true], ["Bananen", null, "kilo", false],
  ]);
  assert.deepEqual(all.products[0].history.points, [{ month: "2026-01", cents: 4000 }, { month: "2026-02", cents: 3600 }]);
  assert.deepEqual(all.products[1].history.points, [{ month: "2026-02", cents: 100 }]);
  assert.deepEqual(all.products[3].history.points, [{ month: "2026-02", cents: 200 }]);
  assert.equal(all.products[0].organic, true);
  assert.equal(all.products[0].nutriScore, "A");
  assert.equal(all.nutriScore?.products, 3);
  close(all.nutriScore?.shares.A, 3 / 5);
  close(all.nutriScore?.shares.E, 2 / 5);
  assert.deepEqual(all.brands.map((b) => b.name), ["AH Biologisch", "Fris"]);
  assert.equal(all.detailed, true);
  assert.equal(summarizePurchases(receipts).detailed, false);
  assert.equal(summarizePurchases(receipts).nutriScore, null);
});

test("has no share of nothing", () => {
  const free = summarizePurchases([receipt("2026-01-10T10:00:00Z", 0, [line(1, "Proefpakje", 0, 1, "Koffie")])]);
  assert.equal(free.categories[0].share, 0);
});
