import type { SheetChangedArgs } from "tisty-api";
import { hello, onAsked, Refused, saidOf } from "../sdk/bridge.ts";
import { letterOf, modKey } from "../sdk/keys.ts";
import type { To } from "./api/ideas.ts";
import { listed } from "./api/listed.ts";
import { openThere, writesDiary } from "./api/places.ts";
import { type Keeper, keeping } from "./api/unsaved.ts";
import { type Board, bornHeading, type Note } from "./core/board.ts";
import { carried, type Wall, wallOf } from "./core/wall.ts";
import { asFiled, asTask, KEPT_FOR_MS, notice } from "./ui/notice.ts";
import { type Actions, openSheet, type Trouble } from "./ui/wall.ts";
import { wordsIn } from "./words/index.ts";

interface Page {
  sheet: SheetChangedArgs | undefined;
  read: (Wall & Pick<Board, "isCut">) | null;
  trouble: Trouble | null;
  /** The key of the idea just added. */
  fresh: string | null;
  readsTasks: boolean;
  makesTasks: boolean;
  writesDiary: boolean;
  opens: boolean;
  captures: boolean;
}

const words = () => wordsIn(document.documentElement.lang);

const dayNamed = (day: string): string =>
  new Date(`${day}T12:00`).toLocaleDateString(document.documentElement.lang, { dateStyle: "long" });

export async function start(into: HTMLElement): Promise<void> {
  const page: Page = {
    sheet: undefined,
    read: null,
    trouble: null,
    fresh: null,
    readsTasks: false,
    makesTasks: false,
    writesDiary: false,
    opens: false,
    captures: false,
  };
  const draw = () => {
    if (!page.sheet?.doc) return;
    const { doc, title, writable, today } = page.sheet;
    const isWhole = !page.read?.isCut;
    show({
      ...page,
      ...docs.known(),
      sent: sent.now(),
      doc,
      title,
      reading: !writable || !isWhole,
      isTooLong: writable && !isWhole,
      today,
      words: words(),
      language: document.documentElement.lang,
    });
  };
  const docs = listed(draw);
  const sent = notice(draw);
  const keep = keeping(
    () => words().ideas,
    (next, isFirst) => {
      if (isFirst) page.trouble = null;
      page.read = { ...wallOf(next), isCut: next.isCut };
      draw();
    },
    (doing, why) => {
      if (why !== null) {
        // First what became of the person's words, whatever the reason.
        const { unread, unkept, reasons } = words();
        const [first, own] = doing === "read" ? [unread, {}] : [unkept, reasons];
        const reason = saidOf(why, own);
        page.trouble = { of: doing, said: reason ? `${first}. ${reason}` : first };
      } else if (page.trouble?.of === doing) page.trouble = null;
      else return;
      draw();
    },
  );
  const show = openSheet(into, {
    ...actionsOf({ page, draw, docs, sent, keep }),
    retry: () => look(),
  });
  let recovered: Keeper | undefined;
  const look = () => {
    if (!page.sheet?.doc) return;
    const { doc, writable } = page.sheet;
    const mine = keep.of(doc);
    draw();
    void mine.look().then((isRead) => {
      if (!isRead || !writable || recovered === mine) return;
      recovered = mine;
      void mine.recover();
    });
  };

  // Heard before waiting for anything, since Tisty tells each change once.
  onAsked("look.changed", draw);
  onAsked("sheet.changed", (next) => {
    page.sheet = next;
    look();
  });
  window.addEventListener("blur", () => void keep.now()?.flush());
  window.addEventListener("keydown", (event) => {
    if (!modKey(event) || event.shiftKey || event.altKey || letterOf(event) !== "s") return;
    event.preventDefault();
    if (!page.sheet?.writable) return;
    void keep
      .now()
      ?.flush()
      .then((isKept) => isKept && sent.tell({ text: words().kept }, KEPT_FOR_MS));
  });
  const met = await hello;
  page.readsTasks = met.permissions.includes("tasks.read");
  page.makesTasks = met.permissions.includes("tasks.write");
  page.opens = met.permissions.includes("ui.open");
  page.captures = met.permissions.includes("ui.capture");
  page.sheet ??= met.sheet;
  void writesDiary()
    .catch(() => false)
    .then((may) => {
      page.writesDiary = may;
      draw();
    });
  look();
}

interface With {
  readonly page: Page;
  readonly draw: () => void;
  readonly docs: ReturnType<typeof listed>;
  readonly sent: ReturnType<typeof notice>;
  readonly keep: ReturnType<typeof keeping>;
}

function actionsOf({ page, draw, docs, sent, keep }: With): Omit<Actions, "retry"> {
  const change = (make: (mine: Keeper) => void) => {
    const mine = keep.now();
    if (!mine) return;
    page.trouble = null;
    make(mine);
  };
  const run = async (work: (mine: Keeper) => Promise<void>) => {
    const mine = keep.now();
    if (!mine) return;
    // What is still not written is said until it is.
    if (page.trouble?.of !== "write") page.trouble = null;
    draw();
    await work(mine).catch((why: unknown) => {
      page.trouble = { of: "ask", said: saidOf(why, words().reasons) ?? words().lost };
      draw();
    });
  };
  const drop = (notes: readonly Note[]) => change((mine) => mine.drop(notes));
  const carry = (note: Note, to: To, where = "") =>
    void run(async (mine) => {
      const made = await mine.move(note, to).catch((why: unknown) => {
        const isDay = to.kind === "diary" && to.to !== undefined;
        if (!isDay || !(why instanceof Refused) || why.why !== "missing") throw why;
        page.trouble = { of: "ask", said: words().noDay };
        draw();
      });
      if (!made) return;
      if (!made.removed) page.trouble = { of: "ask", said: words().stayed };
      sent.tell(to.kind === "task" ? asTask(words(), made, note) : asFiled(words(), made, where));
    });

  return {
    add() {
      if (!page.read) return;
      const heading = bornHeading(page.read.notes, new Date());
      change((mine) => {
        page.fresh = mine.add(heading).key;
        draw();
      });
    },
    move(from, to) {
      const taken = page.read && carried(page.read.hung, from, to);
      if (taken) change((mine) => mine.place(taken.note, taken.before));
    },
    write: ({ note }, text) => change((mine) => mine.write(note, text)),
    leave({ note }, text) {
      const isNew = page.fresh === note.key;
      page.fresh = null;
      if (isNew && !text) drop([note]);
      else if (text !== note.text) change((mine) => mine.write(note, text));
    },
    drop: ({ note }) => drop([note]),
    toTask: (note) => carry(note, { kind: "task" }),
    toToday: (note) => carry(note, { kind: "diary" }, words().today),
    toDay: (note, day) => carry(note, { kind: "diary", to: day }, dayNamed(day)),
    toDoc: (note, { id }, title) => carry(note, { kind: "doc", to: id }, title),
    dropMarked: ({ note }) => drop([note]),
    dropAllMarked: drop,
    unmark: (notes) => void run((mine) => mine.unmark(notes)),
    wantsDocs: docs.want,
    open: openThere,
  };
}

const into = document.getElementById("root");
if (into) void start(into);
