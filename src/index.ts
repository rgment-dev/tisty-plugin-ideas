import { hello, onAsked } from "../sdk/bridge.ts";
import { oneAtATime } from "../sdk/line.ts";
import { rowCounted } from "./api/row.ts";
import { keepIdea } from "./handlers/keep-idea.ts";
import { waiting, wordsIn } from "./words/index.ts";

const words = () => wordsIn(document.documentElement.lang);
const count = oneAtATime(rowCounted((many) => waiting(many, words())));

onAsked("capture.keep", ({ text }) => keepIdea(text, words()));
onAsked("events.changed", count);
// Not told of the changes, the number would stay as it was when this page opened.
const countIfTold = () =>
  hello.then(({ permissions }) => permissions.includes("events.hear") && count());
onAsked("look.changed", countIfTold);
void countIfTold();
