import assert from "node:assert/strict";
import { type TestContext, test } from "node:test";
import type { DocCard, DocRead } from "tisty-api";
import { type Answers, lookIn, refuses, tisty } from "../../sdk/simulated.mjs";
import { notesOf } from "../../src/core/board.ts";
import {
  args,
  asked,
  BREAD,
  doc,
  eventually,
  idea,
  kept,
  MILK,
  nap,
  SHOWN,
  TWO,
  wall,
} from "../ideas.ts";

const NEXT = "2026-02-01-sheet.md";
const TEA = "2026-12-22 08:00 · pink";
const MORE = wall(idea(BREAD, "Bread"), idea(MILK, "Milk"), idea(TEA, "Tea"));
const CHANGED = { kind: "docs", items: [], more: true } as const;

const sheetCard = (id: string, more: Partial<DocCard> = {}) =>
  doc(id, "Ideas", { kind: "ideas", ...more });
const LISTED = [
  doc("trips", "Trips", { kind: "doc" }),
  sheetCard("old.md", { archived: true }),
  sheetCard("page.md", { pageOf: "trips" }),
  sheetCard(SHOWN),
];
const listed = (items: readonly DocCard[]) => ({ items, next: null });
const row = (count: number, countLabel: string | null) => ({
  items: [{ kind: "row", id: "ideas", count, countLabel }],
});
const labelled = (count: number) => {
  if (count === 0) return null;
  return count === 1 ? "1 idea waiting to be sorted out" : `${count} ideas waiting to be sorted out`;
};
const rows = (...counts: readonly number[]) => counts.map((count) => row(count, labelled(count)));

async function started(
  t: TestContext,
  answers: Answers = {},
  without: readonly string[] = [],
  text = TWO,
  language = "en",
) {
  const ideas = kept(text);
  const mine = await tisty(t, {
    without,
    language,
    answers: { ...ideas.answers, "docs.list": listed(LISTED), ...answers },
  });
  const page = await mine.open("index.html");
  return {
    ideas,
    mine,
    page,
    changed: () => mine.ask(page, "events.changed", CHANGED),
    captured: () => mine.ask(page, "capture.keep", { capture: "idea", text: "Du pain" }),
  };
}

type Mine = Awaited<ReturnType<typeof tisty>>;
const times = (mine: Mine, method: Parameters<typeof asked>[1], many: number) =>
  eventually(() => asked(mine, method).length >= many, `${method} is asked ${many} times`);
const said = async (mine: Mine, ...counts: readonly number[]) => {
  await times(mine, "ui.setItems", counts.length);
  assert.deepEqual(args(mine, "ui.setItems"), rows(...counts));
};

test("ui.setItems answered: opening counts the sheet that is no page nor archived", async (t) => {
  const { mine } = await started(t);

  await said(mine, 2);
  assert.deepEqual(args(mine, "docs.get"), [{ id: SHOWN }]);
});

test("a change with one idea more says the new number, without listing again", async (t) => {
  const { ideas, mine, changed } = await started(t);
  await said(mine, 2);

  ideas.write(MORE);
  await changed();

  await said(mine, 2, 3);
  assert.equal(asked(mine, "docs.list").length, 1);
});

test("a change that leaves the number as it was says nothing", async (t) => {
  const { mine, changed } = await started(t);
  await said(mine, 2);

  await changed();
  await times(mine, "docs.get", 2);
  await nap();

  await said(mine, 2);
  assert.equal(asked(mine, "docs.list").length, 1);
});

for (const [how, gone] of [
  ["is missing", () => refuses("missing")()],
  ["comes archived", (read: DocRead) => ({ ...read, archived: true })],
] as const) {
  test(`the sheet is looked for again when it ${how}`, async (t) => {
    const ideas = kept(TWO);
    const next = kept(MORE);
    let isGone = false;
    const { mine, changed } = await started(t, {
      "docs.list": () => listed([sheetCard(isGone ? NEXT : SHOWN)]),
      "docs.get": ({ id }) => {
        if (id === NEXT) return { ...next.answers["docs.get"](), id };
        const read = ideas.answers["docs.get"]();
        return isGone ? gone(read) : read;
      },
    });
    await said(mine, 2);

    isGone = true;
    await changed();

    await said(mine, 2, 3);
    assert.equal(asked(mine, "docs.list").length, 2);
  });
}

test("with no sheet of ideas, none wait", async (t) => {
  const others = listed([doc("trips", "Trips", { kind: "doc" })]);
  const { mine } = await started(t, { "docs.list": others });

  await said(mine, 0);
  assert.equal(asked(mine, "docs.get").length, 0);
});

test("one idea waiting is said in the singular", async (t) => {
  const { mine } = await started(t, {}, [], wall(idea(BREAD, "Bread")));

  await said(mine, 1);
});

for (const [language, one, two] of [
  ["es", "1 idea espera que la ordenes", "2 ideas esperan que las ordenes"],
  ["fr", "1 idée en attente de tri", "2 idées en attente de tri"],
] as const) {
  for (const [count, label, text] of [
    [1, one, wall(idea(BREAD, "Bread"))],
    [2, two, TWO],
  ] as const) {
    test(`what ${count} counts is said in ${language}`, async (t) => {
      const { mine } = await started(t, {}, [], text, language);

      await times(mine, "ui.setItems", 1);
      assert.deepEqual(args(mine, "ui.setItems"), [row(count, label)]);
    });
  }
}

test("a new language says the words again at once, with the same number", async (t) => {
  const { mine, page } = await started(t);
  await said(mine, 2);

  assert.equal((await mine.ask(page, "look.changed", lookIn("fr"))).ok, true);

  await times(mine, "ui.setItems", 2);
  assert.deepEqual(args(mine, "ui.setItems"), [
    ...rows(2),
    row(2, "2 idées en attente de tri"),
  ]);
});

test("a sheet read in two parts has the ideas of both counted", async (t) => {
  const read = kept(TWO).answers["docs.get"]();
  const { mine } = await started(t, {
    "docs.get": (one) =>
      "after" in one
        ? { ...read, body: { text: idea(MILK, "Milk"), cut: false } }
        : { ...read, body: { text: `${wall(idea(BREAD, "Bread"))}\n`, cut: true }, next: "1" },
  });

  await said(mine, 2);
  assert.deepEqual(args(mine, "docs.get"), [{ id: SHOWN }, { id: SHOWN, after: "1" }]);
});

test("an idea fenced or quoted as code is not counted", async (t) => {
  const text = `${TWO}\n\`\`\`\n> [!IDEA] fenced\n\`\`\`\n\n> \`\`\`\n> [!IDEA] quoted\n> \`\`\`\n`;
  const { mine } = await started(t, {}, [], text);

  await said(mine, notesOf(text).length);
  assert.equal(notesOf(text).length, 2);
});

test("events.hear denied: nothing is counted, and a capture is still kept", async (t) => {
  const { mine, page, captured } = await started(t, {}, ["events.hear"]);

  assert.equal((await captured()).ok, true);
  assert.equal((await mine.ask(page, "look.changed", lookIn("fr"))).ok, true);
  await nap();

  for (const method of ["docs.list", "docs.get", "ui.setItems"] as const)
    assert.equal(asked(mine, method).length, 0, method);
});

test("ui.setItems denied: tried again at the next change, and a capture is kept", async (t) => {
  const { mine, changed, captured } = await started(t, {}, ["ui.sheets-others"]);
  await said(mine, 2);

  await changed();

  await said(mine, 2, 2);
  assert.deepEqual(
    asked(mine, "ui.setItems").map((one) => one.refused),
    ["denied", "denied"],
  );
  assert.equal((await captured()).ok, true);
});

test("docs.list denied: no number is said, and a capture is still kept", async (t) => {
  const { mine, changed, captured } = await started(t, {}, ["docs.read"]);
  await times(mine, "docs.list", 1);

  await changed();
  await times(mine, "docs.list", 2);

  assert.equal((await captured()).ok, true);
  assert.deepEqual([...new Set(asked(mine, "docs.list").map((one) => one.refused))], ["denied"]);
  assert.equal(asked(mine, "ui.setItems").length, 0);
});

for (const why of ["denied", "behind"] as const) {
  test(`docs.get ${why}: no number until a later change reads, and a capture is kept`, async (t) => {
    const ideas = kept(TWO);
    let isShut = true;
    const { mine, changed, captured } = await started(t, {
      "docs.get": () => (isShut ? refuses(why)() : ideas.answers["docs.get"]()),
    });
    await times(mine, "docs.get", 1);
    assert.equal((await captured()).ok, true);
    await nap();
    assert.equal(asked(mine, "ui.setItems").length, 0);

    isShut = false;
    await changed();

    await said(mine, 2);
  });
}
