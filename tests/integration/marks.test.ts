import assert from "node:assert/strict";
import { test } from "node:test";
import { refuses } from "../../sdk/simulated.mjs";
import { wordsIn } from "../../src/words/index.ts";
import {
  args,
  asked,
  BREAD,
  eventually,
  idea,
  kept,
  MILK,
  mark,
  nap,
  opened,
  reads,
  SHOWN,
  TWO,
  wall,
} from "../ideas.ts";

const words = wordsIn("en");

test("say who marked them and why, and lose the mark on request", async (t) => {
  const ideas = kept(TWO, [mark(MILK, "Milk")]);
  const entry = ideas.nameOf("Milk");
  const { mine, frame, notes } = await opened(t, ideas);
  const bar = frame.locator(".bar");
  await bar.getByText("Robin says one idea").waitFor();
  const said = (await notes.nth(0).textContent()) ?? "";
  assert.ok(said.includes("Out of date"));
  assert.ok(said.includes("Already bought"));
  const by = await notes.nth(0).locator(".corner").getAttribute("title");
  assert.ok(by?.includes("Robin"));
  await notes.nth(0).getByRole("button", { name: words.unmark }).click();
  await bar.waitFor({ state: "detached" });
  assert.deepEqual(args(mine, "docs.updateEntry"), [
    { id: SHOWN, entry, print: `${MILK}\nMilk`, mark: null },
  ]);
});

test("open the document they name", async (t) => {
  const marks = [
    mark(MILK, "Milk", {
      reason: "duplicate",
      instead: { kind: "doc", id: "Shopping", heading: null, gone: false, title: "Shopping" },
    }),
  ];
  const { mine, notes } = await opened(t, kept(TWO, marks));
  await notes.nth(0).getByText("A copy of «Shopping»").waitFor();
  await notes.nth(0).getByRole("button", { name: "Shopping" }).click();
  await eventually(() => asked(mine, "ui.open").length > 0, "it is opened");
  assert.deepEqual(args(mine, "ui.open"), [{ kind: "doc", id: "Shopping" }]);
  assert.equal(asked(mine, "docs.list").length, 0);
});

const TASK = "01MA57TQTN3JM9HTCWR4A3HF8N";
const moved = (title: string | null) =>
  ({
    reason: "moved",
    instead: { kind: "task", id: TASK, heading: null, gone: title === null, title },
  }) as const;
const tasksAsked = (mine: Parameters<typeof asked>[0]) =>
  mine.calls.filter(({ method }) => method.startsWith("tasks."));

test("as gone to a task, name it and open it, and read no task", async (t) => {
  const { mine, notes } = await opened(t, kept(TWO, [mark(MILK, "Milk", moved("Buy milk"))]));
  await notes.nth(0).getByText("Moved to «Buy milk»").waitFor();
  await notes.nth(0).getByRole("button", { name: "Buy milk" }).click();
  await eventually(() => asked(mine, "ui.open").length > 0, "it is opened");
  assert.deepEqual(args(mine, "ui.open"), [{ kind: "task", id: TASK }]);
  assert.deepEqual(tasksAsked(mine), []);
});

test("as gone to a task, say it is a task, and all else goes on, when they may not be read", async (t) => {
  const { mine, frame, notes, trouble } = await opened(
    t,
    kept(TWO, [mark(MILK, "Milk", moved(null))]),
    { without: ["tasks.read"] },
  );
  await notes.nth(0).getByText("Moved to a task").waitFor();
  assert.equal(await trouble.count(), 0);
  await notes.nth(0).getByRole("button", { name: words.unmark }).click();
  await frame.locator(".bar").waitFor({ state: "detached" });
  await reads(frame, ["Milk", "Bread"]);
  assert.deepEqual(tasksAsked(mine), []);
});

test("as gone to a task, say so when that task is gone", async (t) => {
  const { notes } = await opened(t, kept(TWO, [mark(MILK, "Milk", moved(null))]));
  await notes.nth(0).getByText("Moved to «something that no longer exists»").waitFor();
});

const BOTH = [mark(MILK, "Milk"), mark(BREAD, "Bread")];

test("lose the rest when one was already gone", async (t) => {
  const { mine, frame, trouble } = await opened(t, kept(TWO, BOTH), {
    answers: { "docs.updateEntry": refuses("missing") },
  });
  await frame.getByRole("button", { name: "Unmark all 2" }).click();
  await eventually(() => asked(mine, "docs.listEntries").length === 2, "the sheet is read again");
  await nap();
  assert.equal(asked(mine, "docs.updateEntry").length, 2);
  assert.equal(await trouble.count(), 0);
});

test("keep the mark of an idea that could not be deleted", async (t) => {
  const ideas = kept(TWO, [mark(MILK, "Milk")]);
  const { mine, notes, trouble } = await opened(t, ideas, {
    answers: { "docs.removeEntries": refuses("busy") },
  });
  await notes.nth(0).getByRole("button", { name: words.dropIt }).click();
  await trouble.getByText(words.reasons.busy ?? "").waitFor();
  await nap();
  assert.equal(asked(mine, "docs.updateEntry").length, 0);
  assert.equal(ideas.sheet.text, TWO);
  assert.equal(ideas.sheet.marks.length, 1);
});

test("lose the mark all the same when one of them is refused", async (t) => {
  const ideas = kept(TWO, [mark(MILK, "Milk"), mark(BREAD, "Bread")]);
  const milk = ideas.nameOf("Milk");
  const { mine, frame, trouble } = await opened(t, ideas, {
    answers: {
      "docs.updateEntry": (asks) =>
        asks.entry === milk ? refuses("busy")() : ideas.answers["docs.updateEntry"](asks),
    },
  });
  await frame.locator(".bar").getByRole("button", { name: "Unmark all 2" }).click();
  await trouble.waitFor();
  await frame.locator(".bar").getByText("Robin says one idea").waitFor();
  assert.equal(asked(mine, "docs.updateEntry").length, 2);
});

test("go with no question however many they are, as many at once as Tisty takes", async (t) => {
  const many = Array.from({ length: 51 }, (_, at) => ({
    heading: `2026-12-20 09:${String(at).padStart(2, "0")} · teal`,
    text: `Idea ${at}`,
  }));
  const ideas = kept(
    wall(...many.map(({ heading, text }) => idea(heading, text)), idea(MILK, "Milk")),
    many.map(({ heading, text }) => mark(heading, text)),
  );
  const { mine, frame } = await opened(t, ideas);
  await frame.getByRole("button", { name: "Delete all 51" }).click();
  await reads(frame, ["Milk"]);
  await eventually(() => ideas.sheet.text === wall(idea(MILK, "Milk")), "all are gone");
  const sent = args(mine, "docs.removeEntries") as { entries: unknown[] }[];
  assert.deepEqual(sent.map(({ entries }) => entries.length), [50, 1]);
});

test("go once their idea is deleted", async (t) => {
  const ideas = kept(TWO, [mark(MILK, "Milk")]);
  const { mine, frame, notes } = await opened(t, ideas);
  await notes.nth(0).getByRole("button", { name: words.dropIt }).click();
  await reads(frame, ["Bread"]);
  await frame.locator(".bar").waitFor({ state: "detached" });
  await eventually(() => !ideas.sheet.text.includes("Milk"), "it is gone from the sheet");
  assert.equal(asked(mine, "docs.updateEntry").length, 0);
});
