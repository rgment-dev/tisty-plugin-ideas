import type { DocEntry, EntryMoved, EntryNow, NoteHue, TistyMethods } from "tisty-api";
import { call, Refused } from "../../sdk/bridge.ts";

type Move = TistyMethods["docs.moveEntry"]["args"];
export type To = Pick<Move, "to"> & { readonly kind: NonNullable<Move["kind"]> };

const TRIES = 3;
const REMOVED_AT_ONCE = 50;

/** All a sheet says, entry by entry. */
export async function readSheet(id: string): Promise<readonly DocEntry[]> {
  for (let left = TRIES; left > 0; left -= 1) {
    let part = await call("docs.listEntries", { id });
    const { print } = part;
    const entries = [...part.items];
    while (part.next !== null && part.print === print) {
      part = await call("docs.listEntries", { id, after: part.next });
      entries.push(...part.items);
    }
    // Written between two parts, they are not of the same sheet.
    if (part.print === print) return entries;
  }
  throw new Refused("changed");
}

/** Null when it is there and Tisty does not say by which name. */
export async function addTo(
  doc: string,
  text: string,
  hue: NoteHue | null,
): Promise<EntryNow | null> {
  return (await call("docs.addEntry", { doc, text, ...(hue && { hue }) })).entry;
}

/** Tisty tells the person how many went, with a way to undo it. */
export async function removeFrom(id: string, entries: readonly EntryNow[]): Promise<void> {
  for (let at = 0; at < entries.length; at += REMOVED_AT_ONCE)
    await call("docs.removeEntries", { id, entries: entries.slice(at, at + REMOVED_AT_ONCE) });
}

/** Puts it right before another of its sheet, or last. */
export const placeIn = (
  doc: string,
  { entry, print }: EntryNow,
  before: EntryNow | null,
): Promise<EntryMoved> =>
  call("docs.moveEntry", { doc, entry, print, before: before?.entry ?? null });

export const moveIdea = (doc: string, { entry, print }: EntryNow, to: To): Promise<EntryMoved> =>
  call("docs.moveEntry", { doc, entry, print, ...to });

/** Takes the mark off an idea. One that went meanwhile took its mark along. */
export async function unmark(id: string, { entry, print }: EntryNow): Promise<void> {
  try {
    await call("docs.updateEntry", { id, entry, print, mark: null });
  } catch (why) {
    if (!(why instanceof Refused) || why.why !== "missing") throw why;
  }
}

export async function addIdea(text: string, title: string): Promise<void> {
  await call("docs.addEntry", { kind: "ideas", text, title });
}
