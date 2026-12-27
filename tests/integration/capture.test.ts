import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { refuses, tisty } from "../../sdk/simulated.mjs";
import { wordsIn } from "../../src/words/index.ts";
import { args } from "../ideas.ts";

type Mode = { id: string; shortcut?: boolean };

const captured = { capture: "idea", text: "Du pain" };

test("the person may pick a shortcut that opens its mode", () => {
  const { contributes } = JSON.parse(readFileSync("package/manifest.json", "utf8"));

  const modes = contributes.captures.map(({ id, shortcut }: Mode) => ({ id, shortcut }));

  assert.deepEqual(modes, [{ id: "idea", shortcut: true }]);
});

test("docs.addEntry answered: what was captured is one more idea", async (t) => {
  const mine = await tisty(t, { language: "fr" });
  const page = await mine.open("index.html");

  const said = await mine.ask(page, "capture.keep", captured);

  assert.deepEqual(said, { ok: true, value: null, refused: null });
  assert.deepEqual(args(mine, "docs.addEntry"), [
    { kind: "ideas", text: "Du pain", title: "Idées" },
  ]);
});

test("docs.addEntry denied: the capture says why, in the person's language", async (t) => {
  const mine = await tisty(t, { language: "fr", without: ["docs.write"] });
  const page = await mine.open("index.html");

  const said = await mine.ask(page, "capture.keep", captured);

  assert.equal(said.ok, false);
  assert.equal(said.refused?.message, "unfit");
  assert.deepEqual(said.refused?.data, {
    reason: "What Tisty says of denied, in the language of the person.",
  });
});

test("a capture that was refused says the reason that Tisty gave", async (t) => {
  const mine = await tisty(t, {
    language: "fr",
    answers: { "docs.addEntry": refuses("locked") },
  });
  const page = await mine.open("index.html");

  const said = await mine.ask(page, "capture.keep", captured);

  assert.equal(said.refused?.message, "unfit");
  assert.deepEqual(said.refused?.data, { reason: wordsIn("fr").reasons.locked });
});

test("a capture the sheet of ideas takes no more of says so", async (t) => {
  const mine = await tisty(t, { language: "es", answers: { "docs.addEntry": refuses("unfit") } });
  const page = await mine.open("index.html");

  const said = await mine.ask(page, "capture.keep", captured);

  assert.deepEqual(said.refused?.data, { reason: wordsIn("es").takesNoMore });
});
