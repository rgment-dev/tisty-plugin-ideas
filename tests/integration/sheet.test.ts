import assert from "node:assert/strict";
import { test } from "node:test";
import type { DocsListed, DraftFor } from "tisty-api";
import { lookIn, refuses } from "../../sdk/simulated.mjs";
import { wordsIn } from "../../src/words/index.ts";
import {
  args,
  asked,
  BREAD,
  doc,
  eventually,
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

test("docs.listEntries answered: the ideas hang, the newest first", async (t) => {
  const { boxes, frame } = await opened(t, kept(TWO));
  await boxes.nth(1).waitFor();
  assert.deepEqual(
    await boxes.evaluateAll((all) => all.map((one) => (one as HTMLTextAreaElement).value)),
    ["Milk", "Bread"],
  );
  assert.equal(await frame.locator("main").getAttribute("aria-busy"), null);
});

test("docs.listEntries denied: the page says why, and hangs nothing", async (t) => {
  const { trouble, notes } = await opened(t, kept(TWO), { without: ["docs.read"] });
  assert.ok((await trouble.textContent())?.startsWith(`${words.unread}. `));
  assert.equal(await notes.count(), 0);
});

test("the page says it is reading, and then that there is nothing", async (t) => {
  const ideas = kept(wall());
  const { promise, resolve } = Promise.withResolvers<void>();
  const { frame } = await opened(t, ideas, {
    answers: { "docs.listEntries": () => promise.then(ideas.answers["docs.listEntries"]) },
  });
  await frame.getByText(words.loading).waitFor();
  assert.equal(await frame.locator("main").getAttribute("aria-busy"), "true");
  resolve();
  await frame.getByText(words.none).waitFor();
  assert.equal(await frame.getByText(words.loading).count(), 0);
});

test("without ui.capture, an empty wall does not send anyone to the quick capture", async (t) => {
  const { frame } = await opened(t, kept(wall()), { without: ["ui.capture"] });
  await frame.getByText(words.noneYet, { exact: true }).waitFor();
  assert.equal(await frame.getByText(words.none).count(), 0);
});

test("a reading that fails keeps what was read, and says so", async (t) => {
  let works = true;
  const ideas = kept(TWO);
  const { boxes, trouble, changed } = await opened(t, ideas, {
    answers: {
      "docs.listEntries": () =>
        works ? ideas.answers["docs.listEntries"]() : refuses("failed")(),
    },
  });
  await boxes.nth(1).waitFor();
  works = false;
  await changed();
  await trouble.getByText(words.unread).waitFor();
  assert.equal(await boxes.count(), 2);

  works = true;
  await changed();
  await trouble.waitFor({ state: "detached" });
});

test("a first reading that fails can be tried again, and each failure is told", async (t) => {
  let works = false;
  const ideas = kept(TWO);
  const { mine, frame, boxes, trouble } = await opened(t, ideas, {
    answers: {
      "docs.listEntries": () =>
        works ? ideas.answers["docs.listEntries"]() : refuses("failed")(),
    },
  });
  await trouble.getByText(words.unread).waitFor();
  await trouble.evaluate((one) => {
    new MutationObserver(() => {
      one.dataset.told = "again";
    }).observe(one, { childList: true });
  });
  const retry = frame.getByRole("button", { name: words.retry });
  await retry.click();
  await frame.locator('[role="alert"][data-told="again"]').waitFor();
  assert.equal(asked(mine, "docs.listEntries").length, 2);

  works = true;
  await retry.click();
  await boxes.nth(1).waitFor();
  assert.equal(await trouble.count(), 0);
  assert.equal(await retry.count(), 0);
});

test("only a reading that failed can be tried again", async (t) => {
  const { frame, boxes, trouble } = await opened(t, kept(TWO), { without: ["docs.write"] });
  await boxes.nth(1).fill("Brown bread");
  await trouble.waitFor();
  assert.equal(await frame.getByRole("button", { name: words.retry }).count(), 0);
});

test("drafts.save answered: what is written is held at once, and kept after a pause", async (t) => {
  const ideas = kept(TWO);
  const { mine, boxes } = await opened(t, ideas);
  await boxes.nth(1).fill("Brown bread");
  await eventually(() => asked(mine, "drafts.hold").length > 0, "it is held");
  assert.equal(asked(mine, "drafts.save").length, 0);
  await eventually(() => ideas.sheet.text === TWO.replace("Bread", "Brown bread"), "it is kept");
});

test("drafts.save denied: the page says so, and the words stay in the note", async (t) => {
  const { mine, boxes, trouble } = await opened(t, kept(TWO), {
    answers: { "drafts.save": refuses("denied") },
  });
  await boxes.nth(1).fill("Brown bread");
  await trouble.waitFor();
  assert.equal(asked(mine, "drafts.save").at(-1)?.refused, "denied");
  assert.equal(await boxes.nth(1).inputValue(), "Brown bread");
});

test("drafts.hold refused once: what is written is kept all the same", async (t) => {
  const ideas = kept(TWO);
  let isShut = true;
  const { mine, boxes, trouble } = await opened(t, ideas, {
    answers: {
      "drafts.hold": (asks) => {
        if (!isShut) return ideas.answers["drafts.hold"](asks);
        isShut = false;
        return refuses("denied")();
      },
    },
  });
  await boxes.nth(1).fill("Brown bread");
  await eventually(() => ideas.sheet.text === TWO.replace("Bread", "Brown bread"), "it is kept");
  assert.equal(asked(mine, "drafts.hold")[0]?.refused, "denied");
  assert.equal(await trouble.count(), 0);
});

test("drafts.hold denied each time: the page says so, and the words stay in the note", async (t) => {
  const { mine, boxes, trouble } = await opened(t, kept(TWO), {
    answers: { "drafts.hold": refuses("denied") },
  });
  await boxes.nth(1).fill("Brown bread");
  await trouble.getByText(words.unkept).waitFor();
  assert.equal(asked(mine, "drafts.save").length, 0);
  assert.equal(await boxes.nth(1).inputValue(), "Brown bread");
});

test("what someone else wrote meanwhile stays, with what the person writes", async (t) => {
  const ideas = kept(TWO);
  const { frame, boxes } = await opened(t, ideas);
  await boxes.nth(1).fill("Brown bread");
  ideas.write(TWO.replace("Milk", "Oat milk"));
  const both = TWO.replace("Milk", "Oat milk").replace("Bread", "Brown bread");
  await eventually(() => ideas.sheet.text === both, "both changes are kept");
  await reads(frame, ["Oat milk", "Brown bread"]);
});

test("docs.moveEntry and ui.open answered: an idea becomes a task, which opens", async (t) => {
  const ideas = kept(TWO);
  const entry = ideas.nameOf("Milk");
  const { mine, frame, boxes, tool } = await opened(t, ideas);
  await tool(0, words.task).click({ force: true });
  await frame.getByRole("status").waitFor();
  assert.equal(await boxes.count(), 1);
  assert.deepEqual(args(mine, "docs.moveEntry"), [
    { doc: SHOWN, entry, print: `${MILK}\nMilk`, kind: "task" },
  ]);

  await frame.getByRole("button", { name: words.seeTask }).click();
  await eventually(() => asked(mine, "ui.open").length > 0, "it is opened");
  assert.deepEqual(args(mine, "ui.open"), [{ kind: "task", id: "made" }]);
});

test("docs.moveEntry denied: the idea stays, and the page says why", async (t) => {
  const { mine, boxes, tool, trouble } = await opened(t, kept(TWO), { without: ["docs.write"] });
  await tool(0, words.task).click({ force: true });
  await trouble.waitFor();
  assert.equal(asked(mine, "docs.moveEntry")[0]?.refused, "denied");
  assert.equal(await boxes.count(), 2);
});

test("docs.moveEntry unfit: the page says why in Tisty's words", async (t) => {
  const { boxes, tool, trouble } = await opened(t, kept(TWO), {
    answers: { "docs.moveEntry": refuses("unfit") },
  });
  await tool(0, words.task).click({ force: true });
  await trouble.waitFor();
  assert.equal(
    await trouble.textContent(),
    "What Tisty says of unfit, in the language of the person.",
  );
  assert.equal(await boxes.count(), 2);
});

test("ui.open denied: nothing breaks", async (t) => {
  const { mine, frame, boxes, tool } = await opened(t, kept(TWO), {
    answers: { "ui.open": refuses("denied") },
  });
  await tool(0, words.task).click({ force: true });
  await frame.getByRole("button", { name: words.seeTask }).click();
  await eventually(() => asked(mine, "ui.open").length > 0, "it is asked");
  assert.equal(asked(mine, "ui.open")[0]?.refused, "denied");
  assert.equal(await boxes.count(), 1);
});

test("docs.list answered: an idea is filed in the document looked for", async (t) => {
  const ideas = kept(TWO);
  const entry = ideas.nameOf("Bread");
  const { mine, frame, tool } = await opened(t, ideas);
  await tool(1, words.file).click({ force: true });
  await frame.getByRole("button", { name: "Trips" }).waitFor();
  await frame.getByRole("textbox", { name: words.find }).fill("hom");
  await frame.getByRole("button", { name: "Home" }).click();
  await frame.getByRole("status").getByText(words.filedIn.replace("{{n}}", "Home")).waitFor();
  assert.deepEqual(args(mine, "docs.moveEntry"), [
    { doc: SHOWN, entry, print: `${BREAD}\nBread`, kind: "doc", to: "home" },
  ]);
});

test("who is on a row with the keyboard stays on it when the documents come", async (t) => {
  const { promise, resolve } = Promise.withResolvers<DocsListed>();
  const { mine, frame, tool } = await opened(t, kept(TWO), {
    answers: { "docs.list": () => promise },
  });
  await tool(1, words.file).click({ force: true });
  await frame.getByText(words.docsLoading).waitFor();
  assert.equal(await frame.getByText(words.noDoc).count(), 0);
  await frame.getByRole("textbox", { name: words.find }).press("Tab");
  resolve({ items: [doc("trips", "Trips")], next: null, apart: [] });
  await frame.getByRole("button", { name: "Trips" }).waitFor();
  await frame.page().keyboard.press("Enter");
  await eventually(() => asked(mine, "docs.moveEntry").length > 0, "it is filed");
  assert.equal((args(mine, "docs.moveEntry")[0] as { kind: string }).kind, "diary");
});

test("docs.list denied: an idea still goes to today's diary", async (t) => {
  const { mine, frame, tool } = await opened(t, kept(TWO), {
    answers: { "docs.list": refuses("denied") },
  });
  await tool(1, words.file).click({ force: true });
  await frame.getByText(words.docsUnread).waitFor();
  assert.equal(await frame.getByText(words.noDoc).count(), 0);
  await frame.getByRole("button", { name: words.today }).click();
  await eventually(() => asked(mine, "docs.moveEntry").length > 0, "it is moved");
  assert.equal((args(mine, "docs.moveEntry")[0] as { kind: string }).kind, "diary");
});

test("without writing in the diary, an idea is offered only the documents", async (t) => {
  const lacks = { by: "person", permission: "docs.write", ask: "now" } as const;
  const { mine, frame, tool } = await opened(t, kept(TWO), {
    answers: { "permissions.check": { lacks, assistants: null } },
  });
  await tool(1, words.file).click({ force: true });
  await frame.getByRole("button", { name: "Trips" }).waitFor();
  assert.equal(await frame.getByRole("button", { name: words.diary }).count(), 0);
  assert.deepEqual(args(mine, "permissions.check"), [
    { method: "docs.moveEntry", reach: { kind: "diary" } },
  ]);
});

test("the documents that did not come are asked for again the next time, marks or not", async (t) => {
  let works = false;
  const { frame, tool } = await opened(t, kept(TWO, [mark(MILK, "Milk")]), {
    answers: {
      "docs.list": () =>
        works ? { items: [doc("trips", "Trips")], next: null, apart: [] } : refuses("busy")(),
    },
  });
  await tool(1, words.file).click({ force: true });
  await frame.getByText(words.docsUnread).waitFor();
  await frame.getByRole("button", { name: words.cancel }).click();
  works = true;
  await tool(1, words.file).click({ force: true });
  await frame.getByRole("button", { name: "Trips" }).waitFor();
});

const TASK = {
  reason: "moved",
  instead: { kind: "task", id: "task", heading: null, gone: false, title: "Buy milk" },
} as const;

test("a mark names the task the idea went to, and opens it", async (t) => {
  const { mine, frame } = await opened(t, kept(TWO, [mark(MILK, "Milk", TASK)]));
  await frame.locator(".mark").getByRole("button", { name: "Buy milk" }).click();
  await eventually(() => asked(mine, "ui.open").length > 0, "it is opened");
  assert.deepEqual(args(mine, "ui.open"), [{ kind: "task", id: "task" }]);
});

test("without ui.open, a mark still names where the idea went, and nothing offers to open it", async (t) => {
  const { mine, frame, boxes, tool } = await opened(t, kept(TWO, [mark(MILK, "Milk", TASK)]), {
    without: ["ui.open"],
  });
  await frame.locator(".mark").getByText("Buy milk").waitFor();
  assert.equal(await frame.locator(".mark").getByRole("button", { name: "Buy milk" }).count(), 0);

  await tool(1, words.task).click({ force: true });
  await frame.getByRole("status").waitFor();
  assert.equal(await frame.getByRole("status").getByRole("button").count(), 0);
  assert.equal(await boxes.count(), 1);
  assert.equal(asked(mine, "ui.open").length, 0);
});

test("without tasks.write, no idea offers to become a task, and it is still filed", async (t) => {
  const { mine, frame, tool } = await opened(t, kept(TWO), { without: ["tasks.write"] });
  await tool(0, words.file).waitFor({ state: "attached" });
  assert.equal(await tool(0, words.task).count(), 0);
  await tool(0, words.file).click({ force: true });
  await frame.getByRole("button", { name: words.today }).click();
  await eventually(() => asked(mine, "docs.moveEntry").length > 0, "it is moved");
});

test("a task the person does not let it read is not named", async (t) => {
  const hidden = { ...TASK, instead: { ...TASK.instead, gone: true, title: null } };
  const { mine, frame } = await opened(t, kept(TWO, [mark(MILK, "Milk", hidden)]), {
    without: ["tasks.read"],
  });
  await frame.locator(".mark").getByText(words.movedTask).waitFor();
  assert.equal(asked(mine, "tasks.get").length, 0);
});

test("docs.updateEntry answered: the mark goes and the idea stays", async (t) => {
  const ideas = kept(TWO, [mark(MILK, "Milk")]);
  const entry = ideas.nameOf("Milk");
  const { mine, frame, boxes } = await opened(t, ideas);
  await frame.locator(".mark").getByRole("button", { name: words.unmark }).click();
  await frame.locator(".mark").waitFor({ state: "detached" });
  assert.deepEqual(args(mine, "docs.updateEntry"), [
    { id: SHOWN, entry, print: `${MILK}\nMilk`, mark: null },
  ]);
  assert.equal(await boxes.count(), 2);
});

test("docs.updateEntry denied: the mark stays, and the page says why", async (t) => {
  const { mine, frame, trouble } = await opened(t, kept(TWO, [mark(MILK, "Milk")]), {
    without: ["docs.write"],
  });
  await frame.locator(".mark").getByRole("button", { name: words.unmark }).click();
  await trouble.waitFor();
  assert.equal(asked(mine, "docs.updateEntry")[0]?.refused, "denied");
  assert.equal(await frame.locator(".mark").count(), 1);
});

test("the words follow the language Tisty turns to, and nothing is read again", async (t) => {
  const { mine, frame, boxes } = await opened(t, kept(TWO));
  await boxes.nth(1).waitFor();
  await mine.ask(frame, "look.changed", lookIn("fr"));
  await frame.getByRole("button", { name: wordsIn("fr").add }).waitFor();
  assert.equal(asked(mine, "docs.listEntries").length, 1);
});

const AGO = 120_000;

/** Words a page held over what one idea said, and left with Tisty so long ago. */
function left(ideas: ReturnType<typeof kept>, text: string, over: string, ago = AGO) {
  const entry = ideas.nameOf("Bread");
  ideas.hold({
    draft: "left",
    to: { of: { doc: SHOWN, entry } },
    text,
    print: text,
    at: new Date(Date.now() - ago).toISOString(),
    state: "same",
    whenClosed: "save",
    whole: false,
    base: `${BREAD}\n${over}`,
  });
}

test("words a page left more than a minute ago are saved on their idea", async (t) => {
  const ideas = kept(TWO);
  left(ideas, "Rye bread", "Bread");
  const { mine, frame } = await opened(t, ideas);
  await reads(frame, ["Milk", "Rye bread"]);
  assert.equal(ideas.sheet.text, TWO.replace("Bread", "Rye bread"));
  assert.deepEqual(args(mine, "drafts.save"), [{ draft: "left" }]);
  assert.equal(asked(mine, "docs.addEntry").length, 0);
  assert.deepEqual(ideas.held(), []);
});

test("words left over what says something else by now hang as a new idea", async (t) => {
  const ideas = kept(TWO);
  left(ideas, "Rye bread", "Old bread");
  const { mine, frame } = await opened(t, ideas);
  await reads(frame, ["Rye bread", "Milk", "Bread"]);
  assert.deepEqual(args(mine, "docs.addEntry"), [{ doc: SHOWN, text: "Rye bread" }]);
  assert.deepEqual(args(mine, "drafts.drop"), [{ draft: "left" }]);
  assert.deepEqual(ideas.held(), []);
});

test("words held just now are left alone", async (t) => {
  const ideas = kept(TWO);
  left(ideas, "Rye bread", "Bread", 0);
  const { mine, frame } = await opened(t, ideas);
  await eventually(() => asked(mine, "drafts.get").length === 1, "what is held is looked at");
  await nap();
  await reads(frame, ["Milk", "Bread"]);
  assert.equal(asked(mine, "drafts.save").length + asked(mine, "docs.addEntry").length, 0);
  assert.deepEqual(ideas.held(), ["Rye bread"]);
});

test("words held just now are put on the sheet once nobody writes them any more", async (t) => {
  const ideas = kept(TWO);
  left(ideas, "Rye bread", "Bread", 58_000);
  const { mine, frame } = await opened(t, ideas);
  await eventually(() => asked(mine, "drafts.get").length === 1, "what is held is looked at");
  assert.equal(asked(mine, "drafts.save").length, 0);
  await reads(frame, ["Milk", "Rye bread"]);
  assert.deepEqual(ideas.held(), []);
});

test("nothing held is asked for when the sheet may not be written", async (t) => {
  const ideas = kept(TWO);
  left(ideas, "Rye bread", "Bread");
  const { mine, frame } = await opened(t, ideas, { sheet: { writable: false } });
  await reads(frame, ["Milk", "Bread"]);
  await nap();
  assert.equal(asked(mine, "drafts.get").length, 0);
});

test("one of those left that Tisty refuses keeps no other from the sheet", async (t) => {
  const ideas = kept(TWO);
  left(ideas, "Rye bread", "Bread");
  ideas.hold({
    draft: "new",
    to: { doc: SHOWN },
    text: "Eggs",
    print: "Eggs",
    at: new Date(Date.now() - AGO).toISOString(),
    state: "same",
    whenClosed: "keep",
    whole: false,
    base: "",
  });
  const { frame, trouble } = await opened(t, ideas, {
    answers: { "drafts.save": refuses("invalid") },
  });
  await reads(frame, ["Eggs", "Milk", "Bread"]);
  await trouble.waitFor();
  assert.deepEqual(ideas.held(), ["Rye bread"]);
});

test("a new idea a page left waiting is put on its own sheet, and not when it got there", async (t) => {
  const waits = (draft: string, text: string, to: DraftFor = { doc: SHOWN }) => ({
    draft,
    to,
    text,
    print: text,
    at: new Date(Date.now() - AGO).toISOString(),
    state: "same" as const,
    whenClosed: "keep" as const,
    whole: false,
    base: "",
  });
  const ideas = kept(TWO);
  ideas.hold(waits("one", "Eggs"));
  ideas.hold(waits("two", "Milk"));
  ideas.hold(waits("three", "Nails", { doc: "another-sheet" }));
  ideas.hold(waits("four", "Soap", { kind: "ideas", title: "Ideas" }));
  const { mine, frame } = await opened(t, ideas);
  await reads(frame, ["Soap", "Eggs", "Milk", "Bread"]);
  await eventually(() => ideas.held().join() === "Nails", "only the one of another sheet is held");
  assert.deepEqual(args(mine, "docs.addEntry"), [
    { doc: SHOWN, text: "Eggs" },
    { doc: SHOWN, text: "Soap" },
  ]);
});

test("docs.removeEntries denied: the idea is seen again, and the page says why", async (t) => {
  const { mine, frame, boxes, tool, trouble } = await opened(t, kept(TWO), {
    without: ["docs.write"],
  });
  await boxes.nth(1).waitFor();
  await tool(1, words.drop).click({ force: true });
  await trouble.waitFor();
  assert.equal(asked(mine, "docs.removeEntries")[0]?.refused, "denied");
  await reads(frame, ["Milk", "Bread"]);
});

test("drafts.drop denied: what ends as it was still says it, and nothing is told", async (t) => {
  const { mine, frame, boxes, trouble } = await opened(t, kept(TWO), {
    answers: { "drafts.drop": refuses("denied") },
  });
  await boxes.nth(1).fill("Breads");
  await eventually(() => asked(mine, "drafts.hold").length === 1, "it is held");
  await boxes.nth(1).fill("Bread");
  await eventually(() => asked(mine, "drafts.drop")[0]?.refused === "denied", "it is refused");
  await nap();
  await reads(frame, ["Milk", "Bread"]);
  assert.equal(await trouble.count(), 0);
});
