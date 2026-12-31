import assert from "node:assert/strict";
import { test } from "node:test";
import { eventually, nap, outside, TO_END, TO_START, wordsOf } from "../ideas.ts";
import { sheetInTisty } from "../sheet-in-tisty.ts";
import { PLAIN, PREFORMATTED, whole } from "../sheets.ts";

test("an idea that was there stays when it is left with no words", async (t) => {
  const page = await sheetInTisty(t, whole(PLAIN));
  await page.boxes.nth(1).fill("");
  await outside(page.frame);
  await eventually(() => page.text() !== whole(PLAIN), "it is written");
  const [first = "", , last = ""] = PLAIN.ideas;
  assert.ok(page.text().includes(first) && page.text().includes(last));
  await page.elsewhere(page.text());
  assert.deepEqual(await wordsOf(page.frame), ["Milk, ñandú y 🚀", "", "Bread"]);
});

test("what two windows type in one idea is all on the sheet", async (t) => {
  const page = await sheetInTisty(t, whole(PLAIN));
  const other = await page.anotherWindow();
  await page.boxes.nth(2).waitFor();
  await other.boxes.nth(2).waitFor();
  await page.boxes.nth(2).press(TO_END);
  await page.boxes.nth(2).pressSequentially(" and butter");
  await other.boxes.nth(2).press(TO_END);
  await other.boxes.nth(2).pressSequentially(" with jam");
  await outside(page.frame);
  await outside(other.frame);
  const isThere = (said: string) => page.text().includes(said);
  await eventually(() => isThere("and butter") && isThere("with jam"), "both are on the sheet");
  await nap();
  assert.ok(isThere("and butter") && isThere("with jam"));
  for (const idea of PLAIN.ideas.slice(1)) assert.ok(isThere(idea));
});

test("the blank lines inside a pre are all there once two windows type around it", async (t) => {
  const page = await sheetInTisty(t, whole(PREFORMATTED));
  const other = await page.anotherWindow();
  await page.boxes.nth(2).waitFor();
  await other.boxes.nth(2).waitFor();
  await page.boxes.nth(0).press(TO_START);
  await page.boxes.nth(0).pressSequentially("Above ");
  await other.boxes.nth(0).press(TO_END);
  await other.boxes.nth(0).pressSequentially(" below");
  await outside(page.frame);
  await outside(other.frame);
  const isThere = (said: string) => page.text().includes(said);
  await eventually(() => isThere("Above <pre>") && isThere("</pre> below"), "both are on the sheet");
  await nap();
  const [, ...inside] = PREFORMATTED.ideas[2]?.split("\n").slice(1, -1) ?? [];
  const poems = page.text().split("<pre>").slice(1);
  assert.ok(poems.length > 0);
  for (const poem of poems) assert.equal(poem.split("> </pre>")[0], `\n${inside.join("\n")}\n`);
  for (const idea of PREFORMATTED.ideas.slice(0, 2)) assert.ok(isThere(idea));
});

for (const [what, theirs] of [
  ["changed", "Rye bread"],
  ["took out", null],
] as const) {
  test(`what is typed in an idea someone else ${what} meanwhile is not lost`, async (t) => {
    const page = await sheetInTisty(t, whole(PLAIN));
    await page.boxes.nth(2).waitFor();
    await page.boxes.nth(2).press(TO_END);
    await page.boxes.nth(2).pressSequentially(" and butter");
    const [first = "", ...rest] = PLAIN.ideas;
    const changed = theirs === null ? [] : [first.replace("Bread", theirs)];
    await page.elsewhere(whole({ ...PLAIN, ideas: [...changed, ...rest] }));
    await outside(page.frame);
    await eventually(() => page.text().includes("and butter"), "what was typed is on the sheet");
    if (theirs !== null) assert.ok(page.text().includes(theirs));
    for (const idea of rest) assert.ok(page.text().includes(idea));
  });
}

test("a page that goes halfway through a word leaves it with Tisty", async (t) => {
  const page = await sheetInTisty(t, whole(PLAIN));
  await page.boxes.nth(2).press(TO_END);
  await page.boxes.nth(2).pressSequentially(" and bu");
  await eventually(() => page.held().some((said) => said.includes("Bread and bu")), "it is held");
  await page.frame.page().close();
  assert.ok([...page.held(), page.text()].some((said) => said.includes("Bread and bu")));
});
