import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Marked } from "../../src/core/board.ts";
import { latestOf, stamped } from "../../src/core/marks.ts";
import { countSaid, markedBy, type Why, whyOf } from "../../src/ui/saying.ts";
import { filled, wordsIn } from "../../src/words/index.ts";

const words = wordsIn("en");
const mark = (over: Partial<Marked["mark"]> = {}): Marked => ({
  key: "k",
  entry: { entry: "e", print: "p" },
  heading: "h",
  text: "t",
  mark: {
    at: "2026-12-20T10:00:00Z",
    said: "",
    via: null,
    reason: null,
    instead: null,
    ...over,
  },
});

describe("the words", () => {
  it("are the same ones in every language, and a reason fits the quick capture", () => {
    for (const language of ["es-CL", "fr"]) {
      const said = wordsIn(language);
      assert.notEqual(said, words);
      assert.deepEqual(Object.keys(said).sort(), Object.keys(words).sort());
      assert.deepEqual(Object.keys(said.reasons).sort(), Object.keys(words.reasons).sort());
    }
    for (const said of [words, wordsIn("es"), wordsIn("fr")])
      for (const one of Object.values(said.reasons)) assert.ok((one?.length ?? 0) < 200);
    assert.equal(wordsIn("pt"), words);
  });

  it("take what they are given as it is", () => {
    assert.equal(filled("«{{n}}»", "$& $1"), "«$& $1»");
  });
});

describe("an idea an assistant marked", () => {
  it("names who marked it, when it said so", () => {
    assert.equal(
      markedBy(mark({ via: "Robin" }).mark, words),
      "Robin says this idea has had its day",
    );
    assert.equal(markedBy(mark().mark, words), words.marked);
    assert.equal(countSaid([mark({ via: "Robin" })], words), "Robin says one idea has had its day");
    assert.equal(countSaid([mark()], words), words.oneMarked);
    assert.equal(
      countSaid([mark({ via: "Robin" }), mark({ via: "Robin" })], words),
      "Robin says 2 ideas have had their day",
    );
    assert.equal(
      countSaid([mark({ via: "Robin" }), mark()], words),
      "An agent says 2 ideas have had their day",
    );
  });

  it("dates the latest mark, with its day only when it was not today", () => {
    const marks = [mark(), mark({ at: "2026-12-21T10:00:00Z" })];
    assert.equal(latestOf(marks), "2026-12-21T10:00:00Z");
    assert.equal(latestOf([]), undefined);
    const at = new Date(2026, 11, 20, 10, 5);
    assert.equal(stamped(at.toISOString(), "en", at), "10:05 AM");
    assert.equal(stamped(at.toISOString(), "en", new Date(2026, 11, 22)), "Sun, Dec 20 10:05 AM");
  });

  it("says why, and names what it points to", () => {
    const notes = [{ ...mark(), heading: "there", text: "Bread", mark: null }];
    const said = ({ before, to, after }: Why) => `${before}${to?.name ?? ""}${after}`;
    const why = (over: Partial<Marked["mark"]>, readsTasks = true) =>
      said(whyOf(mark(over), { notes, readsTasks }, words));
    const to = (kind: "doc" | "task", title: string | null, gone = false) =>
      ({ kind, id: "1", heading: null, gone, title }) as const;
    const idea = (heading: string) =>
      ({ kind: "doc", id: "sheet", heading, gone: false, title: null }) as const;
    assert.equal(why({ reason: "wrong" }), "Wrong");
    assert.equal(why({ reason: "duplicate", instead: idea("there") }), "A copy of «Bread»");
    assert.equal(
      why({ reason: "duplicate", instead: idea("not there") }),
      "A copy of «something that no longer exists»",
    );
    assert.equal(why({ reason: "moved", instead: to("doc", "Trips") }), "Moved to «Trips»");
    assert.equal(
      why({ reason: "superseded", instead: to("doc", null, true) }),
      "Replaced by «something that no longer exists»",
    );
    assert.equal(why({ reason: "moved", instead: to("task", "Buy milk") }), "Moved to «Buy milk»");
    assert.equal(
      why({ reason: "moved", instead: to("task", null, true) }),
      "Moved to «something that no longer exists»",
    );
    // With no permission Tisty says it is gone, though it may be there.
    const hidden = to("task", null, true);
    assert.equal(why({ reason: "moved", instead: hidden }, false), "Moved to a task");
    assert.equal(why({ reason: "duplicate", instead: hidden }, false), "A copy of a task");
    assert.equal(why({ reason: "superseded", instead: hidden }, false), "Replaced by a task");
    assert.equal(why({ reason: null, via: "Robin" }), "Robin says this idea has had its day");
  });
});
