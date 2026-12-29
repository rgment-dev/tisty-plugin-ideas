import assert from "node:assert/strict";
import { test } from "node:test";
import type { Frame } from "playwright-core";
import { wordsIn } from "../../src/words/index.ts";
import { eventually, nap, outside, wordsOf } from "../ideas.ts";
import { type SheetInTisty, sheetInTisty } from "../sheet-in-tisty.ts";
import { LOOSE, TIDY, type Written, whole } from "../sheets.ts";

const words = wordsIn("en");
const MOVE_DOWN = process.platform === "darwin" ? "Control+Alt+ArrowDown" : "Alt+ArrowDown";
const ALL = [...TIDY, ...LOOSE];
// The box of an idea takes no more letters past these.
const FULL = 140;

/** All that tells one paper from another, as the person sees it. */
const seen = (frame: Frame) =>
  frame.locator("main").evaluate((main) => ({
    intro: main.querySelector(".intro")?.textContent ?? "",
    ideas: [...main.querySelectorAll<HTMLElement>(".sticky")].map((one) => ({
      words: one.querySelector<HTMLTextAreaElement>("textarea")?.value,
      when: one.querySelector(".when")?.textContent,
      hue: one.dataset.hue,
      paper: `${one.dataset.wide} ${one.dataset.hold} ${one.dataset.pin} ${one.style.cssText}`,
    })),
  }));

async function shows(page: SheetInTisty, one: Written) {
  if (page.text() !== whole(one)) await page.elsewhere(whole(one));
  const { frame } = page;
  await eventually(async () => (await wordsOf(frame)).length === one.ideas.length, `${one.name} is shown`);
  await nap(50);
}

/** The place on the wall, the newest first, of an idea of the sheet. */
const hangs = ({ ideas }: Written, nth: number) => ideas.length - 1 - nth;

/** What is on each side of an idea of the sheet, byte for byte. */
const around = ({ head, ideas, between, end }: Written, nth: number) => ({
  before: [head, ...ideas.slice(0, nth), ""].join(between),
  after: nth === ideas.length - 1 ? end : ["", ...ideas.slice(nth + 1)].join(between) + end,
});

function isApart(said: string, { before, after }: ReturnType<typeof around>, what: string) {
  assert.equal(said.slice(0, before.length), before, `${what}: what is before it`);
  assert.equal(said.slice(said.length - after.length), after, `${what}: what is after it`);
}

test("the sheet as it is on the wall", async (t) => {
  const page = await sheetInTisty(t, whole(ALL[0] as Written));

  await t.test("each idea keeps its words, its date and its paper", async (t) => {
    const said: Record<string, unknown> = {};
    for (const one of ALL) {
      await shows(page, one);
      said[one.name] = await seen(page.frame);
    }
    t.assert.snapshot(said);
  });

  await t.test("going through every idea and leaving it as it was writes nothing", async () => {
    const before = page.writes();
    for (const one of ALL) {
      await shows(page, one);
      for (let at = 0; at < one.ideas.length; at += 1) await page.boxes.nth(at).focus();
      await outside(page.frame);
      await page.settled();
      assert.equal(page.text(), whole(one), one.name);
    }
    assert.equal(page.writes(), before);
  });

  await t.test("an idea that changes leaves every other byte of the sheet as it was", async () => {
    for (const one of TIDY) {
      for (let nth = 0; nth < one.ideas.length; nth += 1) {
        await shows(page, one);
        const box = page.boxes.nth(hangs(one, nth));
        const was = await box.inputValue();
        if (was.length >= FULL) continue;
        await box.press("ControlOrMeta+End");
        await box.pressSequentially("!");
        await outside(page.frame);
        const what = `idea ${nth} of ${one.name}`;
        await eventually(() => page.text() !== whole(one), `${what} is written`);
        isApart(page.text(), around(one, nth), what);
        assert.equal((await wordsOf(page.frame))[hangs(one, nth)], `${was}!`, what);
      }
    }
  });

  await t.test("an idea that goes takes no other byte with it", async () => {
    for (const one of TIDY) {
      for (let nth = 0; nth < one.ideas.length; nth += 1) {
        await shows(page, one);
        await page.tool(hangs(one, nth), words.drop).click();
        await outside(page.frame);
        const left = whole({ ...one, ideas: one.ideas.filter((_, at) => at !== nth) });
        const what = `idea ${nth} of ${one.name}`;
        await eventually(() => page.text() !== whole(one), `${what} is gone`);
        assert.equal(page.text(), left, what);
      }
    }
  });

  await t.test("an idea taken to another place changes the order and not one byte more", async () => {
    for (const one of TIDY) {
      await shows(page, one);
      await page.boxes.nth(0).press(MOVE_DOWN);
      await outside(page.frame);
      const [last = "", before = ""] = one.ideas.toReversed();
      const moved = whole({ ...one, ideas: [...one.ideas.slice(0, -2), last, before] });
      if (last === before) await page.settled();
      else await eventually(() => page.text() !== whole(one), `the newest of ${one.name} is moved`);
      assert.equal(page.text(), moved, one.name);
    }
  });

  await t.test("a new idea goes last on the sheet, dated and coloured, and touches nothing else", async () => {
    for (const one of TIDY) {
      await shows(page, one);
      await page.frame.getByRole("button", { name: words.add }).click();
      await page.boxes.nth(one.ideas.length).waitFor();
      await page.boxes.nth(0).pressSequentially("New one");
      const paper = (await seen(page.frame)).ideas[0]?.paper;
      await outside(page.frame);
      await eventually(() => page.text().includes("New one"), `it is on ${one.name}`);
      const { before } = around({ ...one, ideas: [...one.ideas, ""] }, one.ideas.length);
      isApart(page.text(), { before, after: one.end }, one.name);
      const [head = "", said, ...more] = page
        .text()
        .slice(before.length, -one.end.length)
        .split(/\r?\n/);
      assert.match(head, /^> \[!IDEA\] \d{4}-\d{2}-\d{2} \d{2}:\d{2} · [a-z]+$/);
      assert.deepEqual([said, ...more], ["> New one"]);
      await page.elsewhere(page.text());
      assert.equal((await seen(page.frame)).ideas[0]?.paper, paper, `its paper on ${one.name}`);
    }
  });

  await t.test("a new idea left with no words leaves the sheet byte for byte", async () => {
    for (const one of TIDY) {
      await shows(page, one);
      await page.frame.getByRole("button", { name: words.add }).click();
      await page.boxes.nth(one.ideas.length).waitFor();
      await outside(page.frame);
      await eventually(async () => (await wordsOf(page.frame)).length === one.ideas.length, "it goes");
      await page.settled();
      assert.equal(page.text(), whole(one), one.name);
    }
  });
});
