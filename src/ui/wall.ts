import { made, place, say } from "../../sdk/draw.ts";
import { isMarked, type Marked, type Note } from "../core/board.ts";
import type { Known } from "../core/marks.ts";
import type { Hung, Wall } from "../core/wall.ts";
import { marksBar } from "./bar.ts";
import { button } from "./dom.ts";
import type { Docs } from "./filing.ts";
import { hanging } from "./hanging.ts";
import type { Mark } from "./mark.ts";
import { noticeLine, type Sent } from "./notice.ts";
import { type Answers, questions } from "./questions.ts";
import { markedBy, unopened, whyOf } from "./saying.ts";
import type { Shared, StickyActions } from "./sticky.ts";

export interface Trouble {
  readonly of: "read" | "write" | "ask";
  readonly said: string;
}

export interface SheetView extends Shared, Docs {
  /** Null until it is read for the first time. */
  readonly read: Wall | null;
  /** The document on screen, and what it is called. */
  readonly doc: string;
  readonly title: string | null;
  /** What was read before stays under it. */
  readonly trouble: Trouble | null;
  readonly sent: Sent | null;
  /** Whether an idea is so long that it can only be read here, though the sheet may be written. */
  readonly isTooLong: boolean;
  /** Whether it may open what an idea points to, or where one went. */
  readonly opens: boolean;
  /** Whether an idea may go to a day of the diary. */
  readonly writesDiary: boolean;
  /** Whether the quick capture has its mode. */
  readonly captures: boolean;
  readonly readsTasks: Known["readsTasks"];
  /** The day it is, as 2026-12-21. */
  readonly today: string;
  /** The key of the one just added, which takes the cursor. */
  readonly fresh: string | null;
}

type OnOne = Pick<StickyActions, "write" | "leave" | "drop" | "open" | "dropMarked">;
export interface Actions extends OnOne, Answers {
  retry(): void;
  add(): void;
  move(from: number, to: number): void;
  toTask(note: Note): void;
  dropAllMarked(notes: readonly Note[]): void;
  unmark(notes: readonly Note[]): void;
}

const markedIn = (view: SheetView): readonly Marked[] => view.read?.notes.filter(isMarked) ?? [];

function markOn({ note }: Hung, view: SheetView): Mark | null {
  if (!isMarked(note)) return null;
  const { readsTasks, words } = view;
  const why = whyOf(note, { notes: view.read?.notes ?? [], readsTasks }, words);
  return {
    by: markedBy(note.mark, words),
    why: view.opens ? why : unopened(why),
    said: note.mark.said,
  };
}

function readSheet(actions: Actions, again: () => void) {
  let view: SheetView | null = null;
  const marked = () => (view ? markedIn(view) : []);
  const title = made("h1");
  const add = button("", actions.add, { className: "link" });
  const header = made("header");
  const intro = made("p", { className: "intro" });
  const none = made("p", { className: "none" });
  const tooLong = made("p", { className: "too-long", role: "status" });
  const over = questions(actions, again);
  const wall = hanging(
    {
      ...actions,
      file: ({ note }) => over.file(note, view?.doc ?? "", view?.writesDiary ? view.today : null),
      toTask: ({ note }) => actions.toTask(note),
      unmark: ({ note }) => actions.unmark([note]),
    },
    again,
  );
  const bar = marksBar({
    unmark: () => actions.unmark(marked()),
    drop: () => actions.dropAllMarked(marked()),
  });

  return {
    drawn(now: SheetView, read: Wall, said: readonly (Element | null)[]) {
      view = now;
      const { words, reading } = now;
      const gone = markedIn(now);
      say(title, now.title || words.ideas);
      say(add, words.add);
      place(header, [title, reading ? null : add]);
      say(intro, read.intro);
      say(none, now.captures ? words.none : words.noneYet);
      say(tooLong, words.tooLong);
      if (gone.length > 0) bar.update(gone, now);
      wall.update(read, (one) => markOn(one, now), now);
      over.update(now, words);
      return [
        header,
        ...said,
        now.isTooLong ? tooLong : null,
        gone.length > 0 ? bar.bar : null,
        read.intro ? intro : null,
        read.notes.length === 0 ? none : wall.list,
        ...over.boxes(),
      ];
    },
    settle: wall.settle,
  };
}

export function openSheet(into: Element, actions: Actions): (view: SheetView) => void {
  let view: SheetView | null = null;
  const main = made("main");
  const loading = made("p", { className: "none loading" });
  const why = made("p", { className: "trouble", role: "alert" });
  const retry = button("", actions.retry, { className: "link" });
  const failed = made("div", { className: "failed" });
  const notice = noticeLine(actions.open);
  const sheet = readSheet(actions, () => view && draw(view));

  function draw(now: SheetView) {
    const { read, sent, trouble, words } = now;
    // Written again even when it says the same, so a screen reader tells each time that failed.
    if (trouble !== view?.trouble) why.replaceChildren(trouble?.said ?? "");
    view = now;
    main.ariaBusy = read === null && trouble === null ? "true" : null;
    say(loading, words.loading);
    say(retry, words.retry);
    if (sent) notice.update(now.opens ? sent : { text: sent.text });
    place(failed, [why, trouble?.of === "read" ? retry : null]);
    const told = trouble ? failed : null;
    if (read) place(main, sheet.drawn(now, read, [sent ? notice.line : null, told]));
    else place(main, [told ?? loading]);
    if (!main.isConnected) into.append(main);
    if (read) sheet.settle(read, now.fresh);
  }
  return draw;
}
