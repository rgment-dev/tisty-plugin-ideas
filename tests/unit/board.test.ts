import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { boardOf, bornHeading, placed } from "../../src/core/board.ts";
import { HUES, hueOf, shapeOf, stampOf, whenOf } from "../../src/core/note.ts";
import { kept, mark } from "../ideas.ts";
import { notesOf } from "../markdown.ts";

const read = (name: string) => readFileSync(new URL(`../${name}`, import.meta.url), "utf8");
const sheet = read("sheet.md").replaceAll("\r\n", "\n");
const said: { ideas: { heading: string; text: string }[] } = JSON.parse(read("sheet.json"));

const ONE = { heading: "2026-12-20 09:30 · teal", text: "Bread" };
const TWO = { heading: "2026-12-21 09:30 · coral", text: "Milk\nand eggs" };
const BODY =
  "---\nview: notes\n---\n\n# Ideas\n\nLoose ones.\n\n> [!IDEA] 2026-12-20 09:30 · teal\n> Bread\n\n> [!IDEA] 2026-12-21 09:30 · coral\n> Milk\n> and eggs\n";

const listed = (text: string, marks: Parameters<typeof kept>[1] = []) =>
  kept(text, marks).answers["docs.listEntries"]().items;

describe("the sheet as notes", () => {
  it("reads each idea and what is said before them", () => {
    const { intro, notes, isCut } = boardOf(listed(BODY));
    assert.deepEqual(
      notes.map(({ heading, text }) => ({ heading, text })),
      [ONE, TWO],
    );
    assert.equal(intro, "Loose ones.");
    assert.equal(isCut, false);
    assert.ok(notes.every(({ key, entry }) => key === entry?.entry && entry.print));
    assert.equal(new Set(notes.map(({ key }) => key)).size, 2);
  });

  it("hangs one by the key it already had, and keeps its mark", () => {
    const entries = listed(BODY, [mark(ONE.heading, ONE.text)]);
    const [one, two] = boardOf(entries, (entry) => `key of ${entry}`).notes;
    assert.equal(one?.key, `key of ${one?.entry?.entry}`);
    assert.equal(one?.mark?.said, "Already bought");
    assert.equal(two?.mark, null);
  });

  it("says when an idea did not come whole", () => {
    const cut = listed(BODY).map((entry) => ({
      ...entry,
      pieces: entry.pieces.map((piece) => ({ ...piece, text: { ...piece.text, cut: true } })),
    }));
    assert.equal(boardOf(cut).isCut, true);
  });

  it("takes one right before another or last, and moves nothing that is not there", () => {
    const three = { heading: "2026-12-22 · pink", text: "Tea" };
    const { notes } = boardOf(listed(`${BODY}\n> [!IDEA] ${three.heading}\n> Tea\n`));
    const [a = "", b = "", c = ""] = notes.map(({ key }) => key);
    const order = (key: string, before: string | null) =>
      placed(notes, key, before).map(({ text }) => text);
    assert.deepEqual(order(c, a), ["Tea", "Bread", TWO.text]);
    assert.deepEqual(order(a, null), [TWO.text, "Tea", "Bread"]);
    assert.deepEqual(order(a, c), [TWO.text, "Bread", "Tea"]);
    assert.equal(placed(notes, "gone", a), notes);
    assert.equal(placed(notes, b, b), notes);
  });

  it("dates a new one and never gives it the colour of the last", () => {
    const at = new Date(2026, 11, 22, 9, 5);
    assert.equal(stampOf(at), "2026-12-22 09:05");
    const { notes } = boardOf(listed(BODY));
    const last = hueOf(TWO.heading);
    for (const roll of [0, 0.09, 0.5, 0.999]) {
      const heading = bornHeading(notes, at, roll);
      assert.equal(heading.startsWith("2026-12-22 09:05 · "), true);
      assert.notEqual(hueOf(heading), last);
      assert.ok(hueOf(heading) < HUES.length);
    }
  });

  it("says when it was written, or what its heading says", () => {
    assert.equal(whenOf(ONE.heading, "en"), "Dec 20 · 09:30");
    assert.equal(whenOf("2026-12-22 · pink", "en"), "Dec 22");
    assert.equal(whenOf("Groceries · teal · left", "en"), "Groceries");
    assert.equal(whenOf(ONE.heading, "es"), "20 dic · 09:30");
    assert.equal(whenOf(ONE.heading, "en"), "Dec 20 · 09:30");
    assert.deepEqual(shapeOf(ONE.heading), shapeOf(ONE.heading));
    assert.notDeepEqual(shapeOf(ONE.heading, 1), shapeOf(ONE.heading));
  });
});

describe("the sheet Tisty reads too", () => {
  for (const [ending, body] of [
    ["a line feed", sheet],
    ["a carriage return and a line feed", sheet.replaceAll("\n", "\r\n")],
  ]) {
    it(`is read by these tests as the same ideas, lines ending in ${ending}`, () => {
      assert.deepEqual(notesOf(body), said.ideas);
    });
  }
});
