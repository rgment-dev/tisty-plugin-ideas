import type {
  DocEntries,
  DocEntry,
  DocListed,
  DocsAddEntryArgs,
  DocsMoveEntryArgs,
  DocsRemoveEntriesArgs,
  DocsUpdateEntryArgs,
  DraftCard,
  DraftsHoldArgs,
  EntryNow,
  IdeaMark,
} from "tisty-api";
import { refuses } from "../sdk/simulated.mjs";
import { stampOf } from "../src/core/note.ts";
import { type Block, blockOf, introOf, type Note, notesOf, rewritten } from "./markdown.ts";

export const SHOWN = "2026-01-01-sheet.md";

export interface MarkedIdea extends Note {
  readonly mark: IdeaMark;
}

export const doc = (id: string, title: string, more: Partial<DocListed> = {}): DocListed =>
  ({
    id,
    title,
    pageOf: null,
    above: null,
    changedAt: "2026-12-01T10:00:00Z",
    locked: false,
    archived: false,
    ...more,
  }) as DocListed;

const printOf = ({ heading, text }: Note) => `${heading}\n${text}`;
const no = (why: Parameters<typeof refuses>[0]): never => refuses(why)();

/** A Tisty with one sheet of ideas. It names each idea for good, and says no to who writes over what it did not read. */
export function kept(text: string, marks: readonly MarkedIdea[] = []) {
  const sheet = { text, marks: [...marks] };
  const drafts = new Map<string, DraftCard & { readonly base: string }>();
  /** What each draft left in its idea once it was saved: a page that types on goes on from there. */
  const landed = new Map<string, string>();
  let named = 0;
  let turn = 0;
  const newName = () => {
    named += 1;
    return `e-${named}`;
  };
  let names = notesOf(text).map(newName);

  /** Someone else writes: an idea keeps its name while it says the same, or while its heading does. */
  const write = (next: string) => {
    const [was, now] = [notesOf(sheet.text), notesOf(next)];
    const left = names.map((name, at) => ({ name, note: was[at] }));
    const take = (isIt: (one: Note | undefined) => boolean) => {
      const at = left.findIndex(({ note }) => isIt(note));
      return at < 0 ? undefined : left.splice(at, 1)[0]?.name;
    };
    const same = now.map((one) => take((had) => had?.heading === one.heading && had.text === one.text));
    names = now.map(
      (one, at) => same[at] ?? take((had) => had?.heading === one.heading) ?? newName(),
    );
    put(next);
  };
  const put = (next: string) => {
    sheet.text = next;
    turn += 1;
  };
  const at = (name: string) => names.indexOf(name);
  const now = (name: string): EntryNow => {
    const note = notesOf(sheet.text)[at(name)];
    return note ? { entry: name, print: printOf(note) } : no("missing");
  };
  const found = (name: string, print: string): { nth: number; note: Note } => {
    const note = notesOf(sheet.text)[at(name)];
    if (!note) return no("missing");
    return printOf(note) === print ? { nth: at(name), note } : no("changed");
  };
  const whole = () => String(turn);
  const written = (name: string | null) => ({
    id: SHOWN,
    print: whole(),
    entry: name === null ? null : now(name),
  });
  const without = (gone: readonly number[]) => {
    put(rewritten(sheet.text, (all) => all.filter((_, nth) => !gone.includes(nth))));
    names = names.filter((_, nth) => !gone.includes(nth));
  };
  const says = (nth: number, note: Note, text: string) => {
    sheet.marks = sheet.marks.filter(({ mark, ...one }) => printOf(one) !== printOf(note));
    const said = blockOf({ heading: note.heading, text });
    put(rewritten(sheet.text, (all) => all.map((one, other) => (other === nth ? said : one))));
  };
  const listed = (): DocEntry[] => {
    const piece = (entry: string, said: string, mark: IdeaMark | null) => ({
      entry,
      print: said,
      kind: "note" as const,
      text: { text: said, cut: false },
      via: null,
      at: null,
      title: null,
      hue: null,
      mark,
    });
    const intro = introOf(sheet.text);
    const opening = { entry: "e-0", print: intro, day: null, heading: null, level: null };
    return [
      ...(intro ? [{ ...opening, pieces: [{ ...piece("p-0", intro, null), kind: "words" as const }] }] : []),
      ...notesOf(sheet.text).map((note, nth) => {
        const mark = sheet.marks.find((one) => printOf(one) === printOf(note))?.mark ?? null;
        const name = names[nth] ?? "";
        const pieces = [piece(`${name}.0`, note.text, mark)];
        return { ...now(name), day: null, heading: note.heading, level: null, pieces };
      }),
    ];
  };

  return {
    sheet,
    write,
    /** The words Tisty holds and that are not on the sheet. */
    held: () => [...drafts.values()].map(({ text }) => text),
    hold: (card: DraftCard & { readonly base: string }) => void drafts.set(card.draft, card),
    nameOf: (text: string) => names[notesOf(sheet.text).findIndex((one) => one.text === text)] ?? "",
    answers: {
      "docs.listEntries": (): DocEntries => ({ items: listed(), next: null, print: whole() }),
      "docs.addEntry": ({ text, hue }: DocsAddEntryArgs) => {
        const name = newName();
        const heading = `${stampOf(new Date())} · ${hue ?? "teal"}`;
        put(rewritten(sheet.text, (all) => [...all, blockOf({ heading, text })]));
        names = [...names, name];
        return written(name);
      },
      "docs.updateEntry": ({ entry, print, text, mark }: DocsUpdateEntryArgs) => {
        const { nth, note } = found(entry, print);
        if (mark === null) sheet.marks = sheet.marks.filter((one) => printOf(one) !== printOf(note));
        if (text !== undefined) says(nth, note, text);
        return written(entry);
      },
      "docs.removeEntries": ({ entries }: DocsRemoveEntriesArgs) => {
        without(entries.map(({ entry, print }) => found(entry, print).nth));
        return { answer: "done" as const, print: whole(), review: null, things: [] };
      },
      "docs.moveEntry": ({ entry = "", print, kind, before = null }: DocsMoveEntryArgs) => {
        const { nth } = found(entry, print);
        if (kind) {
          without([nth]);
          return { id: "made", removed: true, title: "Milk", print: whole(), entry: null };
        }
        const moved = <T>(all: readonly T[]): T[] => {
          const left = all.filter((_, other) => other !== nth);
          const place = before === null ? left.length : at(before) - (at(before) > nth ? 1 : 0);
          return left.toSpliced(place, 0, all[nth] as T);
        };
        put(rewritten(sheet.text, (all: readonly Block[]) => moved(all)));
        names = moved(names);
        return { id: SHOWN, removed: true, title: null, print: whole(), entry: now(entry) };
      },
      "drafts.hold": ({ to, text, draft, print = "", whenClosed = "save" }: DraftsHoldArgs): DraftCard => {
        const { of } = to;
        const entry = (of && "entry" in of && of.entry) || "";
        // What is to come goes on from nothing.
        const there = to.doc || to.kind ? { print: "" } : now(entry);
        const name = draft && (drafts.has(draft) || landed.has(draft)) ? draft : `d-${newName()}`;
        const base = drafts.get(name)?.base ?? landed.get(name) ?? print;
        const card = {
          draft: name,
          to,
          text,
          print: text,
          at: new Date().toISOString(),
          state: there.print === base ? ("same" as const) : ("changed" as const),
          whenClosed,
          whole: false,
        };
        drafts.set(name, { ...card, base });
        return card;
      },
      "drafts.get": () => ({ items: [...drafts.values()], next: null }),
      "drafts.save": ({ draft }: { draft: string }) => {
        const one = drafts.get(draft) ?? no("missing");
        const { of } = one.to;
        const entry = (of && "entry" in of && of.entry) || "";
        const there = now(entry);
        const answer = { review: null, things: [], print: null };
        if (there.print !== one.base) return { ...answer, answer: "waiting" as const };
        const { nth, note } = found(entry, there.print);
        says(nth, note, one.text);
        drafts.delete(draft);
        landed.set(draft, now(entry).print);
        return { ...answer, answer: "done" as const, print: now(entry).print };
      },
      "drafts.drop": ({ draft }: { draft: string }) => {
        if (!drafts.delete(draft)) no("missing");
        return { answer: "done" as const, print: null, review: null, things: [] };
      },
      "docs.list": { items: [doc("trips", "Trips"), doc("home", "Home")], next: null, apart: [] },
    },
  };
}
