import assert from "node:assert/strict";
import { test } from "node:test";
import type { Locator } from "playwright-core";
import { refuses } from "../../sdk/simulated.mjs";
import { wordsIn } from "../../src/words/index.ts";
import {
  args,
  asked,
  BREAD,
  eventually,
  kept,
  nap,
  opened,
  outside,
  PAUSE_MS,
  reads,
  SHOWN,
  stopped,
  TO_END,
  TO_START,
  TWO,
} from "../ideas.ts";

const words = wordsIn("en");
const typed = async (box: Locator, said: string) => {
  await box.press(TO_END);
  await box.pressSequentially(said);
};
const held = (mine: Parameters<typeof args>[0]) =>
  (args(mine, "drafts.hold") as { text: string }[]).map((one) => one.text);

test("what is changed is held at once and written once, after a pause in the typing", async (t) => {
  const ideas = kept(TWO);
  const { mine, frame, boxes, trouble } = await opened(t, ideas);
  await boxes.nth(1).waitFor();
  const clock = await stopped(frame);
  const twice = TWO.replace("Bread", "Breadbc");

  await typed(boxes.nth(1), "b");
  await eventually(() => held(mine).length === 1, "it is held");
  await clock.runFor(PAUSE_MS - 1);
  await typed(boxes.nth(1), "c");
  await eventually(() => held(mine).length === 2, "it is held again");
  await reads(frame, ["Milk", "Breadbc"]);
  assert.deepEqual(held(mine), ["Breadb", "Breadbc"]);
  await clock.runFor(PAUSE_MS - 1);
  await nap();
  assert.equal(asked(mine, "drafts.save").length, 0);

  await clock.runFor(1);
  await eventually(() => ideas.sheet.text === twice, "it is written");
  await clock.runFor(PAUSE_MS);
  await nap();
  assert.equal(asked(mine, "drafts.save").length, 1);
  assert.equal(await trouble.count(), 0);
});

test("what is changed leaves what someone else wrote meanwhile as they left it", async (t) => {
  const ideas = kept(TWO);
  const { mine, frame, boxes } = await opened(t, ideas);
  await boxes.nth(1).waitFor();
  ideas.write(TWO.replace("Milk", "Oat milk"));
  await typed(boxes.nth(1), "b");
  await outside(frame);
  const both = TWO.replace("Milk", "Oat milk").replace("Bread", "Breadb");
  await eventually(() => ideas.sheet.text === both, "both changes are kept");
  await reads(frame, ["Oat milk", "Breadb"]);
  assert.deepEqual(
    asked(mine, "drafts.save").map((one) => one.refused),
    [null],
  );
});

test("a new idea that landed and nobody said so is not added twice", async (t) => {
  const ideas = kept(TWO);
  const { mine, frame, boxes, trouble, changed } = await opened(t, ideas, {
    answers: {
      "docs.addEntry": (asked) => {
        ideas.answers["docs.addEntry"](asked);
        return refuses("timeout")();
      },
    },
  });
  await boxes.nth(1).waitFor();
  const clock = await stopped(frame);
  const jot = async (said: string) => {
    const before = await boxes.count();
    await frame.getByRole("button", { name: words.add }).click();
    await boxes.nth(before).waitFor();
    await boxes.nth(0).fill(said);
    await trouble.getByText(words.reasons.timeout ?? "").waitFor();
  };
  const once = (said: string) => ideas.sheet.text.split(`> ${said}\n`).length === 2;

  await jot("Eggs");
  await changed();
  await trouble.waitFor({ state: "detached" });
  await clock.runFor(PAUSE_MS);
  await nap();
  assert.equal(asked(mine, "docs.addEntry").length, 1);
  await reads(frame, ["Eggs", "Milk", "Bread"]);

  await jot("Ham");
  await clock.runFor(PAUSE_MS);
  await trouble.waitFor({ state: "detached" });
  await nap();
  assert.equal(asked(mine, "docs.addEntry").length, 2);
  await reads(frame, ["Ham", "Eggs", "Milk", "Bread"]);
  assert.ok(once("Eggs") && once("Ham"));
});

test("what ends as it was is not written, and nothing is held", async (t) => {
  const ideas = kept(TWO);
  const { mine, frame, boxes } = await opened(t, ideas);
  await boxes.nth(1).waitFor();
  const clock = await stopped(frame);
  await typed(boxes.nth(1), "b");
  await eventually(() => held(mine).length === 1, "it is held");
  await boxes.nth(1).press("Backspace");
  await eventually(() => held(mine).length === 2, "both keys are held");
  await clock.runFor(PAUSE_MS);
  await eventually(() => ideas.held().length === 0, "nothing is held");
  await nap();
  assert.equal(asked(mine, "drafts.save").length, 0);
});

test("what could not be written stays on the screen, is said, and goes in the next try", async (t) => {
  const ideas = kept(TWO);
  let shut = true;
  const { mine, frame, boxes, trouble } = await opened(t, ideas, {
    answers: {
      "drafts.save": (asked) => (shut ? refuses("locked")() : ideas.answers["drafts.save"](asked)),
    },
  });
  await typed(boxes.nth(1), "b");
  await trouble.getByText("is locked").waitFor();
  assert.equal(asked(mine, "drafts.save").length, 1);
  await reads(frame, ["Milk", "Breadb"]);

  shut = false;
  await nap(PAUSE_MS + 200);
  assert.equal(asked(mine, "drafts.save").length, 1);
  await outside(frame);
  await eventually(() => ideas.sheet.text === TWO.replace("Bread", "Breadb"), "it is kept");
  await trouble.waitFor({ state: "detached" });
});

test("an idea goes as it says once what was typed is written, and the sheet is read again", async (t) => {
  const ideas = kept(TWO);
  const { mine, frame, boxes, tool } = await opened(t, ideas);
  await boxes.nth(1).waitFor();
  await stopped(frame);
  const entry = ideas.nameOf("Bread");
  await typed(boxes.nth(1), "b");
  await tool(1, words.file).click();
  await frame.getByRole("button", { name: words.today }).click();
  await frame.getByRole("status").getByText(words.today).waitFor();
  await eventually(() => mine.calls.at(-1)?.method === "docs.listEntries", "the sheet is read again");

  assert.deepEqual(args(mine, "docs.moveEntry"), [
    { doc: SHOWN, entry, print: `${BREAD}\nBreadb`, kind: "diary" },
  ]);
  const methods = mine.calls.map((one) => one.method);
  assert.ok(methods.indexOf("drafts.save") >= 0);
  assert.ok(methods.indexOf("drafts.save") < methods.indexOf("docs.moveEntry"));
  await frame.getByRole("button", { name: words.openDoc }).click();
  await eventually(() => asked(mine, "ui.open").length > 0, "what was made is opened");
  assert.deepEqual(args(mine, "ui.open"), [{ kind: "doc", id: "made" }]);
});

test("an idea does not go while what was typed could not be written", async (t) => {
  const { mine, boxes, tool, trouble } = await opened(t, kept(TWO), {
    answers: { "drafts.save": refuses("busy") },
  });
  await typed(boxes.nth(1), "b");
  await tool(1, words.task).click();
  await trouble.getByText(words.reasons.busy ?? "").waitFor();
  await nap();
  assert.equal(await trouble.textContent(), `${words.unkept}. ${words.reasons.busy}`);
  assert.equal(asked(mine, "docs.moveEntry").length, 0);
});

test("Ctrl+S writes at once what is changed, and says so for a moment", async (t) => {
  const ideas = kept(TWO);
  const { mine, frame, boxes } = await opened(t, ideas);
  await boxes.nth(1).waitFor();
  const clock = await stopped(frame);
  await typed(boxes.nth(1), "b");
  await boxes.nth(1).press("ControlOrMeta+s");
  await eventually(() => asked(mine, "drafts.save").length === 1, "it is written with no pause");
  const status = frame.getByRole("status");
  await status.getByText(words.kept, { exact: true }).waitFor();
  assert.equal(await status.getByRole("button").count(), 0);
  await clock.runFor(1_500);
  await status.waitFor({ state: "detached" });
});

test("typing with no pause is written within two seconds, and the cursor stays where it was", async (t) => {
  const ideas = kept(TWO);
  const { mine, frame, boxes } = await opened(t, ideas);
  const box = boxes.nth(1);
  await box.waitFor();
  await box.press(TO_START);
  await box.press("ArrowRight");
  const clock = await stopped(frame);

  for (const [at, letter] of [..."ycol"].entries()) {
    await box.press(letter);
    await eventually(() => held(mine).length === at + 1, "it is held");
    await clock.runFor(500);
  }
  const typedSo = TWO.replace("Bread", "Bycolread");
  await eventually(() => ideas.sheet.text === typedSo, "it is written without a pause");
  assert.equal(asked(mine, "drafts.save").length, 1);
  assert.equal(await box.inputValue(), "Bycolread");
  assert.equal(await box.evaluate((one: HTMLTextAreaElement) => one.selectionStart), 5);
});

test("a letter still being composed is not cut by the writing", async (t) => {
  const ideas = kept(TWO);
  const { frame, boxes } = await opened(t, ideas);
  const box = boxes.nth(1);
  await box.waitFor();
  await box.press(TO_END);
  const clock = await stopped(frame);
  const page = frame.page();
  const input = await page.context().newCDPSession(page);

  await input.send("Input.imeSetComposition", { text: "´", selectionStart: 1, selectionEnd: 1 });
  await clock.runFor(2_000);
  await eventually(() => ideas.sheet.text === TWO.replace("Bread", "Bread´"), "it is written while composing");
  await input.send("Input.insertText", { text: "é" });
  assert.equal(await box.inputValue(), "Breadé");
});

test("what is typed while a write is on its way waits its turn", async (t) => {
  const ideas = kept(TWO);
  const waiting: (() => void)[] = [];
  const { mine, frame, boxes } = await opened(t, ideas, {
    answers: {
      "drafts.save": (asks) =>
        new Promise((done) => waiting.push(() => done(ideas.answers["drafts.save"](asks)))),
    },
  });
  const box = boxes.nth(1);
  await box.waitFor();
  await box.press(TO_END);
  const clock = await stopped(frame);

  await box.press("b");
  await clock.runFor(2_000);
  await eventually(() => waiting.length === 1, "the first is on its way");
  await box.press("c");
  await clock.runFor(2_000);
  await nap();
  assert.equal(asked(mine, "drafts.save").length, 1);
  waiting.shift()?.();
  await eventually(() => waiting.length === 1, "the second goes after it");
  waiting.shift()?.();
  await eventually(() => ideas.sheet.text === TWO.replace("Bread", "Breadbc"), "both are written");
});

test("what was written is not said to be unkept when only reading it again fails", async (t) => {
  const ideas = kept(TWO);
  let shut = false;
  const { frame, boxes, trouble } = await opened(t, ideas, {
    answers: {
      "docs.listEntries": () =>
        shut ? refuses("failed")() : ideas.answers["docs.listEntries"](),
    },
  });
  await boxes.nth(1).waitFor();
  shut = true;
  await typed(boxes.nth(1), "b");
  await outside(frame);
  await trouble.getByText(words.unread).waitFor();
  await nap();
  assert.equal(ideas.sheet.text, TWO.replace("Bread", "Breadb"));
  assert.equal((await trouble.textContent())?.includes(words.unkept), false);

  shut = false;
  await frame.getByRole("button", { name: words.retry }).click();
  await trouble.waitFor({ state: "detached" });
});

test("an idea removed while its last words are on their way is removed with them", async (t) => {
  const ideas = kept(TWO);
  const waiting: (() => void)[] = [];
  const { frame, boxes, tool, trouble } = await opened(t, ideas, {
    answers: {
      "drafts.save": (asks) =>
        new Promise((done) => waiting.push(() => done(ideas.answers["drafts.save"](asks)))),
    },
  });
  await boxes.nth(1).waitFor();
  const clock = await stopped(frame);
  await typed(boxes.nth(1), "b");
  await clock.runFor(PAUSE_MS);
  await eventually(() => waiting.length === 1, "the last words are on their way");
  await tool(1, words.drop).click();
  await reads(frame, ["Milk"]);
  waiting.shift()?.();
  await eventually(() => !ideas.sheet.text.includes("Bread"), "it is gone with them");
  await reads(frame, ["Milk"]);
  assert.equal(await trouble.count(), 0);
});

test("what is typed while a new idea is on its way ends on the sheet, in the same box", async (t) => {
  const ideas = kept(TWO);
  const waiting: (() => void)[] = [];
  const { mine, frame, boxes } = await opened(t, ideas, {
    answers: {
      "docs.addEntry": (asks) =>
        new Promise((done) => waiting.push(() => done(ideas.answers["docs.addEntry"](asks)))),
    },
  });
  await boxes.nth(1).waitFor();
  await frame.getByRole("button", { name: words.add }).click();
  await boxes.nth(2).waitFor();
  const box = await boxes.nth(0).elementHandle();
  assert.ok(box);
  await boxes.nth(0).pressSequentially("E");
  await eventually(() => waiting.length === 1, "it is on its way");
  await boxes.nth(0).pressSequentially("ggs and ham");
  waiting.shift()?.();
  await eventually(() => ideas.sheet.text.includes("> Eggs and ham\n"), "all of it is on the sheet");
  await nap(PAUSE_MS + 200);
  await reads(frame, ["Eggs and ham", "Milk", "Bread"]);
  assert.equal(asked(mine, "docs.addEntry").length, 1);
  assert.equal(await box.evaluate((one) => one === document.activeElement), true);
});

test("a new idea Tisty could not take yet is held to be asked for, and goes in once", async (t) => {
  const ideas = kept(TWO);
  let isBusy = true;
  const { mine, frame, boxes, trouble } = await opened(t, ideas, {
    answers: {
      "docs.addEntry": (asks) => (isBusy ? refuses("busy")() : ideas.answers["docs.addEntry"](asks)),
    },
  });
  await boxes.nth(1).waitFor();
  await frame.getByRole("button", { name: words.add }).click();
  await boxes.nth(2).waitFor();
  await boxes.nth(0).fill("Eggs");
  await trouble.waitFor();
  await eventually(() => ideas.held().includes("Eggs"), "Tisty holds it");
  const holds = args(mine, "drafts.hold") as { to: { doc?: string }; whenClosed?: string }[];
  assert.ok(holds.every(({ to, whenClosed }) => to.doc === SHOWN && whenClosed === "keep"));

  isBusy = false;
  await boxes.nth(0).press("Control+s");
  await trouble.waitFor({ state: "detached" });
  await eventually(() => ideas.held().length === 0, "nothing is held");
  assert.equal(ideas.sheet.text.split("> Eggs\n").length, 2);
});

test("a new idea written as its sheet is locked is held all the same, and goes in once it may", async (t) => {
  const ideas = kept(TWO);
  let isLocked = true;
  const { frame, boxes, trouble } = await opened(t, ideas, {
    answers: {
      "docs.addEntry": (asks) => (isLocked ? refuses("locked")() : ideas.answers["docs.addEntry"](asks)),
      "drafts.hold": (asks) =>
        isLocked && asks.to.doc ? refuses("locked")() : ideas.answers["drafts.hold"](asks),
    },
  });
  await boxes.nth(1).waitFor();
  await frame.getByRole("button", { name: words.add }).click();
  await boxes.nth(2).waitFor();
  await boxes.nth(0).fill("Eggs");
  await trouble.waitFor();
  await eventually(() => ideas.held().join() === "Eggs", "Tisty holds it");
  await boxes.nth(0).fill("Eggs and ham");
  await eventually(() => ideas.held().join() === "Eggs and ham", "and what is typed next");

  isLocked = false;
  await boxes.nth(0).press("Control+s");
  await trouble.waitFor({ state: "detached" });
  await eventually(() => ideas.held().length === 0, "nothing is held");
  assert.equal(ideas.sheet.text.split("> Eggs and ham\n").length, 2);
});

test("an idea Tisty refuses keeps no other from being written", async (t) => {
  const ideas = kept(TWO);
  const { frame, boxes, tool, trouble } = await opened(t, ideas, {
    answers: { "drafts.save": refuses("invalid") },
  });
  await boxes.nth(1).waitFor();
  await boxes.nth(0).fill("Milky");
  await trouble.waitFor();
  await frame.getByRole("button", { name: words.add }).click();
  await boxes.nth(2).waitFor();
  await boxes.nth(0).fill("Eggs");
  await eventually(() => ideas.sheet.text.includes("> Eggs\n"), "the new one is written");
  await tool(2, words.drop).click({ force: true });
  await eventually(() => !ideas.sheet.text.includes("> Bread\n"), "the other is removed");
  await reads(frame, ["Eggs", "Milky"]);
  assert.ok(ideas.sheet.text.includes("> Milk\n"));
});

test("an idea that comes back hangs apart from what was typed in it meanwhile", async (t) => {
  const ideas = kept(TWO);
  const bread = ideas.nameOf("Bread");
  let isGone = false;
  const { frame, boxes, changed } = await opened(t, ideas, {
    answers: {
      "docs.listEntries": () => {
        const all = ideas.answers["docs.listEntries"]();
        return isGone ? { ...all, items: all.items.filter(({ entry }) => entry !== bread) } : all;
      },
    },
  });
  await boxes.nth(1).waitFor();
  const clock = await stopped(frame);
  await typed(boxes.nth(1), "s");
  isGone = true;
  await changed();
  await clock.runFor(PAUSE_MS);
  await eventually(() => ideas.sheet.text.includes("> Breads\n"), "what was typed is an idea");
  isGone = false;
  await changed();
  await reads(frame, ["Breads", "Milk", "Bread"]);
  await boxes.nth(0).fill("Rye");
  await clock.runFor(PAUSE_MS);
  await eventually(() => ideas.sheet.text.includes("> Rye\n"), "it is written");
  await reads(frame, ["Rye", "Milk", "Bread"]);
  assert.ok(ideas.sheet.text.includes("> Bread\n"));
});

test("a new idea another window put on the sheet meanwhile is not added again", async (t) => {
  const ideas = kept(TWO);
  let isBusy = true;
  const add = ideas.answers["docs.addEntry"];
  const { mine, frame, boxes, trouble, changed } = await opened(t, ideas, {
    answers: { "docs.addEntry": (asks) => (isBusy ? refuses("busy")() : add(asks)) },
  });
  await boxes.nth(1).waitFor();
  await frame.getByRole("button", { name: words.add }).click();
  await boxes.nth(2).waitFor();
  await boxes.nth(0).fill("Eggs");
  await trouble.waitFor();
  isBusy = false;
  add({ doc: SHOWN, text: "Eggs" });
  await changed();
  await boxes.nth(0).press("Control+s");
  await nap(PAUSE_MS + 200);
  await reads(frame, ["Eggs", "Milk", "Bread"]);
  assert.equal(asked(mine, "docs.addEntry").length, 1);
});

test("a new idea Tisty takes with no name and other words is added once", async (t) => {
  const ideas = kept(TWO);
  const { mine, frame, boxes } = await opened(t, ideas, {
    answers: {
      "docs.addEntry": (asks) => ({
        ...ideas.answers["docs.addEntry"]({ ...asks, text: "Eggs." }),
        entry: null,
      }),
    },
  });
  await boxes.nth(1).waitFor();
  await frame.getByRole("button", { name: words.add }).click();
  await boxes.nth(2).waitFor();
  await boxes.nth(0).fill("Eggs");
  await nap(PAUSE_MS + 200);
  await reads(frame, ["Eggs.", "Milk", "Bread"]);
  assert.equal(asked(mine, "docs.addEntry").length, 1);
});

test("a new idea Tisty takes with no name for it is there once", async (t) => {
  const ideas = kept(TWO);
  const { mine, frame, boxes } = await opened(t, ideas, {
    answers: {
      "docs.addEntry": (asks) => ({ ...ideas.answers["docs.addEntry"](asks), entry: null }),
    },
  });
  await boxes.nth(1).waitFor();
  await frame.getByRole("button", { name: words.add }).click();
  await boxes.nth(2).waitFor();
  await boxes.nth(0).fill("Eggs");
  await nap(PAUSE_MS + 200);
  await boxes.nth(0).press("Control+s");
  await nap();
  await reads(frame, ["Eggs", "Milk", "Bread"]);
  assert.equal(asked(mine, "docs.addEntry").length, 1);
});
