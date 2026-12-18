import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanCode, cleanYears, isNameInUse, rankGroup, type Group, type Member } from "./rules.ts";

const scores = (visits: number) => ({ visits, stores: 1, savedShare: 0.1, uniqueProducts: 5, goodScoreShare: 0.5, organicShare: 0.2, bags: 1 });

test("reads codes the way people type them", () => {
  assert.equal(cleanCode("bcdf-ghjk"), "BCDFGHJK");
  assert.equal(cleanCode(" BCDF GHJK "), "BCDFGHJK");
  assert.equal(cleanCode("BCDFGHJ0"), null);
  assert.equal(cleanCode("BCDF"), null);
  assert.equal(cleanCode(null), null);
});

test("accepts possible scores per year only", () => {
  assert.deepEqual(cleanYears({ 2025: scores(3), 2026: scores(4) }), { 2025: scores(3), 2026: scores(4) });
  assert.equal(cleanYears({ 1999: scores(3) }), null);
  assert.equal(cleanYears({ 2026: { visits: 1 } }), null);
  assert.equal(cleanYears({}), null);
  assert.equal(cleanYears([]), null);
});

test("ranks the members who shared that year", () => {
  const members = new Map<string, Member>([
    ["a", { name: "Ans", years: { 2026: scores(10) }, reporters: [] }],
    ["b", { name: "Bob", years: { 2026: scores(20), 2025: scores(1) }, reporters: [] }],
  ]);
  const group: Group = { name: "Huize Zes", members };
  const board = rankGroup("BCDFGHJK", group, 2026, "a");
  assert.deepEqual(board.boards.visits.map(({ name, rank }) => [name, rank]), [["Bob", 1], ["Ans", 2]]);
  assert.equal(board.mine?.visits, 2);
  assert.deepEqual(board.group, { code: "BCDFGHJK", name: "Huize Zes" });
  assert.equal(rankGroup("BCDFGHJK", group, 2025).people, 1);
  assert.equal(isNameInUse(group, "bob", "a"), true);
  assert.equal(isNameInUse(group, "bob", "b"), false);
});
