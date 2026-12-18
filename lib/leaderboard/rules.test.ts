import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanName, cleanScores, cleanYear, isNameTaken, rank, reportsFor, withReport, type Entry } from "./rules.ts";

const scores = { visits: 10, stores: 2, savedShare: 0.1234, uniqueProducts: 50, goodScoreShare: 0.5678, organicShare: 0.1, bags: 3 };
const entry = (name: string, visits: number, reporters: string[] = []): Entry => ({
  name, scores: { ...scores, visits }, reporters,
});

test("cleans names and refuses the ones nobody wants to see", () => {
  assert.equal(cleanName("  Koning   Kaas "), "Koning Kaas");
  assert.equal(cleanName("Zoë-Ann"), "Zoë-Ann");
  for (const bad of ["a", "x".repeat(21), "123", "<b>hoi", "www.x.nl/a", "K4nker", "k u t", "Bonjaar", 5, null]) {
    assert.equal(cleanName(bad), null, String(bad));
  }
});

test("refuses impossible scores", () => {
  assert.equal(cleanScores(scores)?.savedShare, 0.123);
  assert.equal(cleanScores(scores)?.goodScoreShare, 0.568);
  // Older apps only send the first four scores.
  const { goodScoreShare, organicShare, bags, ...first } = scores;
  assert.deepEqual(cleanScores(first), { ...first, savedShare: 0.123, goodScoreShare: 0, organicShare: 0, bags: 0 });
  for (const bad of [{ bags: 1.5 }, { organicShare: 1.2 }, { goodScoreShare: -0.1 }, { bags: "3" }]) {
    assert.equal(cleanScores({ ...scores, ...bad }), null, JSON.stringify(bad));
  }
  assert.ok(goodScoreShare + organicShare + bags > 0);
  for (const bad of [{ visits: 0 }, { visits: 9999 }, { visits: 1.5 }, { stores: 11 }, { savedShare: 0.95 }, { savedShare: NaN }, { uniqueProducts: "5" }]) {
    assert.equal(cleanScores({ ...scores, ...bad }), null, JSON.stringify(bad));
  }
  assert.equal(cleanYear("2026", new Date("2026-12-16")), 2026);
  assert.equal(cleanYear("2027", new Date("2026-12-16")), null);
});

test("shares places, hides reported names and finds your own place", () => {
  const entries = new Map([
    ["a", entry("Anna", 30)],
    ["b", entry("Bram", 30)],
    ["c", entry("Cas", 20)],
    ["d", entry("Dirk", 99, ["1", "2", "3"])],
  ]);
  const result = rank(entries, 2026, "c");
  assert.deepEqual(result.boards.visits.map((row) => [row.name, row.rank]), [["Anna", 1], ["Bram", 1], ["Cas", 3]]);
  assert.equal(result.people, 3);
  assert.equal(result.mine?.visits, 3);
  assert.equal(rank(entries, 2026, "x").mine, null);
  assert.equal(isNameTaken(entries, "anna", "c"), true);
  assert.equal(isNameTaken(entries, "anna", "a"), false);
});

test("keeps the reports of a name when someone renames and comes back", () => {
  const hans = entry("Hans", 5, ["1", "2", "3"]);
  const renamed = { ...hans, name: "Hansje", ...reportsFor(hans, "Hansje") };
  assert.deepEqual(renamed.reporters, []);
  assert.deepEqual(reportsFor(renamed, "hans"), { reporters: ["1", "2", "3"] });
  assert.deepEqual(reportsFor(hans, "HANS").reporters, ["1", "2", "3"]);
  assert.deepEqual(reportsFor(entry("Anna", 5), "Ans"), { reporters: [] });
  assert.deepEqual(reportsFor(null, "Ans"), { reporters: [] });
});

test("counts every reporter once and never makes up an entry", () => {
  assert.deepEqual(withReport(entry("Hans", 5, ["1"]), "2")?.reporters, ["1", "2"]);
  assert.equal(withReport(entry("Hans", 5, ["1"]), "1"), null);
  assert.equal(withReport(null, "1"), null);
});
