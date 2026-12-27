import { hello, onAsked } from "../sdk/bridge.ts";
import { oneAtATime } from "../sdk/line.ts";
import { rowCounted } from "./api/row.ts";
import { keepIdea } from "./handlers/keep-idea.ts";
import { wordsIn } from "./words/index.ts";

const count = oneAtATime(rowCounted());

onAsked("capture.keep", ({ text }) => keepIdea(text, wordsIn(document.documentElement.lang)));
onAsked("events.changed", count);
// Not told of the changes, the number would stay as it was when this page opened.
void hello.then(({ permissions }) => permissions.includes("events.hear") && count());
