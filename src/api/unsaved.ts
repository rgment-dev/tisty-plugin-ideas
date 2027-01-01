import type { DraftCard, DraftFor, EntryMoved, EntryNow } from "tisty-api";
import { call, Refused } from "../../sdk/bridge.ts";
import { type Draft, draftFor, saveDraft } from "../../sdk/draft.ts";
import { type Board, boardOf, type Note, placed } from "../core/board.ts";
import { hueNamed } from "../core/note.ts";
import { addTo, moveIdea, placeIn, readSheet, removeFrom, type To, unmark } from "./ideas.ts";

export const PAUSE_MS = 700;
// Typing with no pause is written all the same, as Tisty keeps a document.
const MOST_MS = 2_000;
const TRIES = 3;
// A page that is still open writes long before this, so what was held earlier is nobody's to write.
const LEFT_MS = 60_000;

export type Doing = "read" | "write";

/** Told each time one ends: with why it failed, or with null. */
export type Ended = (doing: Doing, why: unknown) => void;

export interface Keeper {
  readonly id: string;
  /** Hangs a new idea, which goes on the sheet with its first words. */
  add(heading: string): Note;
  write(note: Note, text: string): void;
  drop(notes: readonly Note[]): void;
  /** Takes their marks off, once what waited is written. */
  unmark(notes: readonly Note[]): Promise<void>;
  /** Takes one right before another, or last. */
  place(note: Note, before: Note | null): void;
  /** Writes what waits, and says whether nothing waits any more. */
  flush(): Promise<boolean>;
  look(): Promise<boolean>;
  /** Puts on the sheet the words that a page that went left with Tisty, and that did not go in by themselves. */
  recover(): Promise<boolean>;
  /** Null when its own words could not be written, so the idea did not go. */
  move(note: Note, to: To): Promise<EntryMoved | null>;
}

interface Typed {
  readonly text: string;
  /** Names what the idea said when the person began to type, or null when it is not on the sheet yet. */
  readonly over: string | null;
}

/** Something asked of the sheet as a whole, shown as done until it is. */
interface Deed {
  seen(notes: readonly Note[]): readonly Note[];
  send(): Promise<unknown>;
}

const isStale = (why: unknown) =>
  why instanceof Refused && (why.why === "changed" || why.why === "missing");

const mayYet = (why: unknown) =>
  !(why instanceof Refused) || why.why === "busy" || why.why === "timeout";

/** Its sheet takes no new idea for now: it is locked, put away or gone. */
const isShut = (why: unknown) =>
  why instanceof Refused && ["locked", "missing", "unfit"].includes(why.why);

let counted = 0;
const newKey = () => {
  counted += 1;
  return `new-${counted}`;
};

/** `titled` names the sheet, as Tisty asks of what goes in a type. */
export function keeper(
  id: string,
  titled: () => string,
  shown: (board: Board) => void,
  ended: Ended,
): Keeper {
  let sheet: Board | undefined;
  /** Those not on the sheet yet, and what was sent of each without an answer. */
  let fresh: readonly Note[] = [];
  const sent = new Map<string, string>();
  const typed = new Map<string, Typed>();
  const drafts = new Map<string, Draft>();
  let deeds: readonly Deed[] = [];
  /** The key each idea hangs by, when it hung before it was on the sheet. */
  const keys = new Map<string, string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let capped: ReturnType<typeof setTimeout> | undefined;
  let working: Promise<unknown> = Promise.resolve();

  const waits = () => typed.size > 0 || deeds.length > 0;
  const there = (key: string) => sheet?.notes.find((one) => one.key === key);
  const show = () => {
    if (!sheet) return;
    const all = [...sheet.notes, ...fresh].map((one) => {
      const mine = typed.get(one.key);
      return mine ? { ...one, text: mine.text } : one;
    });
    const notes = deeds.reduce<readonly Note[]>((left, deed) => deed.seen(left), all);
    shown({ ...sheet, notes });
  };

  const hold = (key: string) => {
    const [mine, entry] = [typed.get(key), there(key)?.entry];
    if (!mine) return;
    const to = entry ? { of: { doc: id, entry: entry.entry } } : { doc: id };
    // One to come is not saved by itself, as it may be going in right then.
    const draft = drafts.get(key) ?? draftFor(to, entry ? {} : { whenClosed: "keep" });
    drafts.set(key, draft);
    // What could not be held is told as it is saved, which tries it once more.
    draft.hold(mine.text, mine.over ?? entry?.print).catch((why: unknown) => {
      if (!entry && isShut(why) && drafts.get(key) === draft) holdApart(key);
    });
  };
  /** Holds a new idea its sheet cannot take for any sheet of ideas, so that its words are not lost. */
  const holdApart = (key: string) => {
    const mine = typed.get(key);
    if (!mine) return;
    const draft = draftFor({ kind: "ideas", title: titled() }, { whenClosed: "keep" });
    drafts.set(key, draft);
    draft.hold(mine.text).catch(() => undefined);
  };
  const letGo = async (key: string) => {
    const draft = drafts.get(key);
    drafts.delete(key);
    await draft?.drop().catch(() => undefined);
  };
  /** Hangs these words as an idea of their own, beside what somebody else left of it. */
  const beside = (note: Note, key: string, text: string) => {
    fresh = [...fresh, { ...note, key, entry: null, mark: null }];
    typed.set(key, { text, over: null });
  };

  const read = async () => {
    const before = new Set(sheet?.notes.map((one) => one.entry?.entry));
    const entries = await readSheet(id);
    const known = (entry: string) => keys.get(entry) ?? entry;
    // One that was sent and not heard of may be there by now, also put by another window.
    for (const { entry, text } of boardOf(entries, known).notes) {
      const isIt = ({ key }: Note) =>
        sent.has(key) && (sent.get(key) === text || typed.get(key)?.text === text);
      const mine = fresh.find(isIt);
      if (!mine || !entry || before.has(entry.entry) || keys.has(entry.entry)) continue;
      keys.set(entry.entry, mine.key);
      lands(mine.key, text);
    }
    const next = boardOf(entries, known);
    for (const [key, { text }] of [...typed]) {
      const now = next.notes.find((one) => one.key === key);
      if (now?.text === text) {
        typed.delete(key);
        void letGo(key);
      } else if (!now && !fresh.some((one) => one.key === key)) {
        const was = there(key);
        typed.delete(key);
        void letGo(key);
        if (!was || !text) continue;
        // It may come back, and by then its key is the one of these words.
        if (was.entry) keys.set(was.entry.entry, newKey());
        beside(was, key, text);
      }
    }
    sheet = next;
    show();
  };

  /** What was typed is on the sheet, and only what was typed since still waits. */
  function lands(key: string, text: string) {
    // On the sheet it is held by its name there, and no more as one to come.
    if (fresh.some((one) => one.key === key)) void letGo(key);
    fresh = fresh.filter((one) => one.key !== key);
    sent.delete(key);
    if (typed.get(key)?.text === text) typed.delete(key);
  }
  const puts = (key: string, note: Note, entry: EntryNow, text: string) => {
    if (!sheet) return;
    const now = { ...note, key, entry, text };
    const isThere = sheet.notes.some((one) => one.key === key);
    const notes = isThere
      ? sheet.notes.map((one) => (one.key === key ? now : one))
      : [...sheet.notes, now];
    sheet = { ...sheet, notes };
    lands(key, text);
    const more = typed.get(key);
    if (!more) return;
    typed.set(key, { ...more, over: entry.print });
    hold(key);
  };
  const born = async (note: Note, text: string) => {
    if (!text) return void typed.delete(note.key);
    if (sent.has(note.key)) {
      await read();
      if (!fresh.includes(note)) return;
    }
    sent.set(note.key, text);
    try {
      const entry = await addTo(id, text, hueNamed(note.heading));
      if (!entry) {
        await read();
        if (!fresh.includes(note)) return;
        // It is there all the same, with its words put in another way.
        if (typed.get(note.key)?.text === text) lands(note.key, text);
        else sent.delete(note.key);
        return show();
      }
      keys.set(entry.entry, note.key);
      puts(note.key, note, entry, text);
    } catch (why) {
      hold(note.key);
      throw why;
    }
  };
  /** Another window may have let go of the draft: what is typed here is held again under a name of its own. */
  const unnamed = (key: string) => (why: unknown) => {
    if (isStale(why)) drafts.delete(key);
    throw why;
  };
  const save = async (key: string) => {
    const mine = typed.get(key);
    if (!mine) return;
    const { text } = mine;
    const unborn = fresh.find((one) => one.key === key);
    if (unborn) return born(unborn, text);
    const note = there(key);
    if (!note?.entry) return void typed.delete(key);
    if (note.text === text) {
      typed.delete(key);
      return letGo(key);
    }
    if (!drafts.has(key)) hold(key);
    const draft = drafts.get(key);
    const settled = draft ? await saveDraft(draft).catch(unnamed(key)) : null;
    if (settled && settled.answer !== "done") {
      // Somebody else changed the same words: both stay, each on its own.
      const last = typed.get(key)?.text ?? text;
      typed.delete(key);
      await letGo(key);
      if (last) beside(note, newKey(), last);
      return read();
    }
    puts(key, note, { ...note.entry, print: settled?.print ?? note.entry.print }, text);
  };

  /** Does it, and once more over what the sheet says by now when that is why it could not be. */
  const surely = async (work: () => Promise<unknown>) => {
    for (let left = TRIES; ; left -= 1) {
      try {
        return await work();
      } catch (why) {
        if (left === 1 || !isStale(why)) throw why;
        await read();
      }
    }
  };
  const undo = (deed: Deed) => {
    deeds = deeds.filter((one) => one !== deed);
    show();
  };
  const write = async () => {
    const had = waits();
    // What could not be written keeps nothing else from it, and is not tried again this time.
    const stuck = new Map<string | Deed, unknown>();
    const next = () => ({
      words: [...typed.keys()].filter((key) => !stuck.has(key)),
      asked: deeds.filter((deed) => !stuck.has(deed)),
    });
    for (let now = next(); now.words.length + now.asked.length > 0; now = next()) {
      for (const key of now.words)
        await surely(() => save(key)).catch((why: unknown) => stuck.set(key, why));
      for (const deed of now.asked) {
        try {
          await surely(() => deed.send());
          deeds = deeds.filter((one) => one !== deed);
        } catch (why) {
          stuck.set(deed, why);
          // One that Tisty will not do is as if it was not asked, and the sheet is seen as it is.
          if (!mayYet(why)) undo(deed);
        }
      }
    }
    for (const why of stuck.values()) throw why;
    // All of it is written by now, whether it can be read again or not.
    if (had) await read().catch((why: unknown) => ended("read", why));
  };
  const inTurn = (doing: Doing, work: () => Promise<void>): Promise<boolean> => {
    const done = working.then(work).then(
      () => {
        ended(doing, null);
        return true;
      },
      (why: unknown) => {
        ended(doing, why);
        return false;
      },
    );
    working = done;
    return done;
  };
  const flush = () => {
    clearTimeout(timer);
    clearTimeout(capped);
    capped = undefined;
    return inTurn("write", write);
  };
  const look = async () => {
    const had = waits();
    const isRead = await inTurn("read", read);
    if (isRead && had && !waits()) ended("write", null);
    return isRead;
  };
  /** Whether the words of a draft went in their own idea. */
  const wentIn = (draft: string) =>
    call("drafts.save", { draft }).then(
      ({ answer }) => answer === "done",
      (why: unknown) => {
        if (why instanceof Refused && why.why === "missing") return false;
        throw why;
      },
    );
  const later = (among?: ReadonlySet<string>, wait = LEFT_MS) =>
    setTimeout(() => void inTurn("write", () => recovered(among)), wait);
  const recover = async ({ draft, text, to }: DraftCard) => {
    if (to.of && (await wentIn(draft))) return;
    const isThere = boardOf(await readSheet(id)).notes.some((one) => one.text === text.trim());
    if (text.trim() && !isThere) await addTo(id, text, null);
    await call("drafts.drop", { draft });
  };
  /** `among` names those that were too recent the last time, as this page may hold others by now. */
  async function recovered(among?: ReadonlySet<string>) {
    const { items } = await call("drafts.get", {}).catch((why: unknown) => {
      if (mayYet(why)) later(among);
      throw why;
    });
    const isHere = ({ doc, kind, of }: DraftFor) =>
      doc === id || kind === "ideas" || (of && "doc" in of && of.doc === id);
    const here = items.filter(({ draft, to }) => isHere(to) && (!among || among.has(draft)));
    const waitOf = ({ at }: DraftCard) => Date.parse(at) + LEFT_MS - Date.now();
    const recent = here.filter((one) => waitOf(one) > 0);
    const left = here.filter((one) => !recent.includes(one));
    if (recent.length > 0) {
      const among = new Set(recent.map(({ draft }) => draft));
      later(among, Math.max(...recent.map(waitOf), PAUSE_MS));
    }
    const failed: unknown[] = [];
    for (const one of left) await recover(one).catch((why: unknown) => failed.push(why));
    if (left.length > 0) await read();
    if (failed.length > 0) throw failed[0];
  }
  const does = (deed: Deed) => {
    deeds = [...deeds, deed];
    show();
    void flush();
  };

  return {
    id,
    add(heading) {
      const note = { key: newKey(), entry: null, heading, text: "", mark: null };
      fresh = [...fresh, note];
      show();
      return note;
    },
    write({ key }, text) {
      const over = typed.get(key)?.over ?? there(key)?.entry?.print ?? null;
      typed.set(key, { text, over });
      show();
      // One that is nowhere yet goes at once, and what is typed until it is there is held as one to come.
      if (there(key) || sent.has(key)) hold(key);
      else void flush();
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), PAUSE_MS);
      capped ??= setTimeout(() => void flush(), MOST_MS);
    },
    drop(notes) {
      // What the person saw may be on its way to the sheet still.
      const goes = new Map(
        notes.map(({ key, text }) => {
          const now = there(key);
          return [key, now && [now.text, text]];
        }),
      );
      for (const key of goes.keys()) typed.delete(key);
      does({
        seen: (all) => all.filter(({ key }) => !goes.has(key)),
        async send() {
          await Promise.all([...goes.keys()].map(letGo));
          fresh = fresh.filter(({ key }) => !goes.has(key));
          // One that says something else by now is not the one the person saw go.
          const entries = [...goes].flatMap(([key, said]) => {
            const now = there(key);
            return now?.entry && (!said || said.includes(now.text)) ? [now.entry] : [];
          });
          if (entries.length > 0) await removeFrom(id, entries);
          if (sheet) {
            const gone = new Set(entries);
            const notes = sheet.notes.filter(({ entry }) => !entry || !gone.has(entry));
            sheet = { ...sheet, notes };
          }
        },
      });
    },
    async unmark(notes) {
      await flush();
      const failed: unknown[] = [];
      const each = async () => {
        for (const { key } of notes) {
          const work = async () => {
            const entry = there(key)?.entry;
            // One whose words still wait is left as it is, since they were written over what it says.
            if (entry && !typed.has(key)) await unmark(id, entry);
          };
          await surely(work).catch((why: unknown) => failed.push(why));
        }
      };
      working = working.then(each);
      await working;
      await look();
      if (failed.length > 0) throw failed[0];
    },
    place({ key }, before) {
      const seen = (all: readonly Note[]) => placed(all, key, before?.key ?? null);
      does({
        seen,
        async send() {
          const [one, next] = [there(key)?.entry, before && there(before.key)?.entry];
          if (one) await placeIn(id, one, next ?? null);
          if (sheet) sheet = { ...sheet, notes: seen(sheet.notes) };
        },
      });
    },
    flush,
    look,
    recover: () => inTurn("write", () => recovered()),
    async move({ key }, to) {
      await flush();
      if (typed.has(key)) return null;
      const entry = there(key)?.entry;
      if (!entry) throw new Refused("missing");
      const made = await moveIdea(id, entry, to);
      await look();
      return made;
    },
  };
}

/** The keeper of the sheet on screen. The one before writes what it had, and is heard no more. */
export function keeping(
  titled: () => string,
  shown: (board: Board, isFirst: boolean) => void,
  ended: Ended,
) {
  let now: Keeper | undefined;
  return {
    now: () => now,
    of(id: string): Keeper {
      if (now?.id === id) return now;
      void now?.flush();
      let wasRead = false;
      const mine = keeper(
        id,
        titled,
        (board) => {
          if (now !== mine) return;
          shown(board, !wasRead);
          wasRead = true;
        },
        (doing, why) => {
          if (now === mine) ended(doing, why);
        },
      );
      now = mine;
      return mine;
    },
  };
}
