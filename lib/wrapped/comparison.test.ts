import assert from "node:assert/strict";
import { test } from "node:test";
import { compareYears } from "./comparison.ts";
import type { Receipt, WrappedPayload } from "./types.ts";

const line = (id: number, name: string) => ({ id, name, quantity: 1, amount: 1, category: null });
const receipt = (date: string, total: number, names: [number, string][] = [], discount = 0): Receipt => ({
  date: `${date}T12:00:00Z`, total, discount, products: names.map(([id, name]) => line(id, name)),
});
const payload = (receipts: Receipt[], previousReceipts: Receipt[], extra: Partial<WrappedPayload> = {}): WrappedPayload => ({
  version: 1, year: 2026, missing: 0, historyStart: "2024-05-01T12:00:00Z", receipts, previousReceipts,
  previous: previousReceipts.map(({ date, total }) => ({ date, total })), ...extra,
});

test("compares with the same part of last year", () => {
  const result = compareYears(payload(
    [receipt("2026-02-01", 10), receipt("2026-03-01", 30, [], 10)],
    [receipt("2025-02-01", 20), receipt("2025-03-02", 999)],
  ));
  assert.deepEqual(result?.visits, [1, 2]);
  assert.deepEqual(result?.spent, [20, 40]);
  assert.deepEqual(result?.averageReceipt, [20, 20]);
  assert.deepEqual(result?.savedShare, [0, 0.2]);
  assert.equal(result?.until, "2026-03-01T12:00:00Z");
});

test("finds new and dropped habits, but not renumbered products or something from last December", () => {
  const days = ["01", "02", "03"];
  const result = compareYears(payload(
    days.map((day) => receipt(`2026-03-${day}`, 1, [[1, "Melk"], [2, "Hummus"], [20, "Brood"], [4, "Kerstkrans"]])),
    [
      ...days.map((day) => receipt(`2025-03-${day}`, 1, [[1, "Melk"], [3, "Cola"], [10, "Brood"]])),
      receipt("2025-12-20", 1, [[4, "Kerstkrans"]]),
    ],
  ));
  assert.deepEqual(result?.started, ["Hummus"]);
  assert.deepEqual(result?.stopped, ["Cola"]);
});

test("shows only totals for receipts from the older extension, and nothing for an incomplete year", () => {
  const before = [receipt("2025-01-05", 20)];
  const now = [receipt("2026-02-01", 10)];
  const totals = compareYears({ ...payload(now, before), previousReceipts: undefined });
  assert.deepEqual(totals?.spent, [20, 10]);
  assert.equal(totals?.stopped, null);
  assert.equal(compareYears(payload(now, before, { historyStart: "2025-03-01T12:00:00Z" })), null);
  assert.equal(compareYears(payload(now, [])), null);
});

test("compares the same dates around a leap year", () => {
  const compare = (year: number, dates: string[], before: string[]) => compareYears(payload(
    dates.map((date) => receipt(`${year}-${date}`, 10)),
    before.map((date) => receipt(`${year - 1}-${date}`, 10)),
    { year, historyStart: "2020-01-01T12:00:00Z" },
  ))?.visits;
  assert.deepEqual(compare(2025, ["03-01", "12-31"], ["03-01", "12-31"]), [2, 2]);
  assert.deepEqual(compare(2025, ["03-01"], ["02-29", "03-01", "03-02"]), [2, 1]);
  assert.deepEqual(compare(2024, ["03-01"], ["03-01", "03-02"]), [1, 1]);
  assert.deepEqual(compare(2024, ["02-29"], ["02-28", "03-01"]), [1, 1]);
});
