import assert from "node:assert/strict";
import { test } from "node:test";
import { payloadForYear, summarizeYears, withDate, type SavedReceipt } from "./archive.ts";
import { computeStats } from "./stats.ts";

const saved = (id: string, date: string, total = 10): SavedReceipt => ({
  id, date, total, discount: 0, products: [],
});

const history = [
  saved("a", "2024-09-18T12:00:00.000Z", 5),
  saved("b", "2025-02-01T12:00:00.000Z"),
  saved("c", "2025-11-01T12:00:00.000Z"),
  saved("d", "2025-12-31T23:30:00.000Z", 20),
  saved("e", "2026-03-01T12:00:00.000Z"),
];

test("summarizes every year on the Dutch calendar, newest first", () => {
  assert.deepEqual(summarizeYears(history), [
    { year: 2026, visits: 2, spent: 30, since: null },
    { year: 2025, visits: 2, spent: 20, since: null },
    { year: 2024, visits: 1, spent: 5, since: "2024-09-18T12:00:00.000Z" },
  ]);
  assert.deepEqual(summarizeYears([]), []);
});

test("treats a history that starts in January as a full year", () => {
  assert.equal(summarizeYears([saved("a", "2025-01-12T12:00:00.000Z")])[0].since, null);
});

test("compares a year with the year before, if that one is complete", () => {
  assert.equal(computeStats(payloadForYear(history, 2026))?.visitsChange, 1);
  assert.equal(computeStats(payloadForYear(history, 2025))?.visitsChange, null);
  assert.equal(computeStats(payloadForYear(history, 2024))?.visits, 1);
  assert.equal(computeStats(payloadForYear(history, 2023)), null);
});

test("counts partial receipts as missing and leaves out broken dates", () => {
  const receipts = [...history, { ...saved("f", "2026-04-01T12:00:00.000Z"), isPartial: true }, saved("g", "ooit")];
  const stats = computeStats(payloadForYear(withDate(receipts), 2026));
  assert.equal(stats?.missing, 1);
  assert.equal(stats?.visits, 3);
});
