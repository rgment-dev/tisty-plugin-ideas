import assert from "node:assert/strict";
import { test } from "node:test";
import { boardOf, placed } from "../../src/core/board.ts";
import { carried, wallOf } from "../../src/core/wall.ts";
import { idea, kept, wall } from "../ideas.ts";

const SAME = "2026-12-20 09:30 · teal";
const BODY = wall(idea(SAME, "One"), idea("2026-12-21 09:30 · red", "Two"), idea(SAME, "Three"));
const board = () => boardOf(kept(BODY).answers["docs.listEntries"]().items);
const texts = (notes: readonly { text: string }[]) => notes.map(({ text }) => text);

test("the newest hangs first, and two with one heading are told apart", () => {
  const { hung, notes } = wallOf(board());
  assert.deepEqual(texts(notes), ["One", "Two", "Three"]);
  assert.deepEqual(
    hung.map(({ note, nth }) => [note.text, nth]),
    [
      ["Three", 1],
      ["Two", 0],
      ["One", 0],
    ],
  );
  assert.equal(new Set(hung.map(({ note }) => note.key)).size, 3);
});

for (const [way, from, to, shown] of [
  ["down", 0, 2, ["Two", "One", "Three"]],
  ["down by one", 0, 1, ["Two", "Three", "One"]],
  ["up", 2, 0, ["One", "Three", "Two"]],
  ["up by one", 2, 1, ["Three", "One", "Two"]],
] as const) {
  test(`one taken ${way} to the place of another hangs there once the sheet has it`, () => {
    const { hung, notes } = wallOf(board());
    const taken = carried(hung, from, to);
    assert.ok(taken);
    const left = placed(notes, taken.note.key, taken.before?.key ?? null);
    assert.deepEqual(texts(left.toReversed()), shown);
  });
}

test("one taken nowhere, or past the ends, changes nothing", () => {
  const { hung } = wallOf(board());
  for (const to of [1, -1, 3]) assert.equal(carried(hung, 1, to), null);
});
