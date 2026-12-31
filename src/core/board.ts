import type { DocEntry, EntryNow, IdeaMark } from "tisty-api";
import { HUES, hueOf, stampOf } from "./note.ts";

export const IDEA_AT_MOST = 140;

export interface Note {
  /** Tells it from the others for as long as it hangs, before it is on the sheet and after. */
  readonly key: string;
  /** What names it on the sheet, or null until it is there. */
  readonly entry: EntryNow | null;
  readonly heading: string;
  readonly text: string;
  readonly mark: IdeaMark | null;
}

export interface Marked extends Note {
  readonly mark: IdeaMark;
}

export const isMarked = (note: Note): note is Marked => note.mark !== null;

/** What the sheet says, the oldest idea first. */
export interface Board {
  readonly intro: string;
  readonly notes: readonly Note[];
  /** Whether an idea is so long that it did not come whole. */
  readonly isCut: boolean;
}

export function boardOf(
  entries: readonly DocEntry[],
  keyOf: (entry: string) => string = (entry) => entry,
): Board {
  const intro = entries
    .filter(({ heading }) => heading === null)
    .flatMap(({ pieces }) => pieces.map(({ text }) => text.text));
  const notes = entries.flatMap(({ entry, print, heading, pieces: [said] }): Note[] =>
    heading === null
      ? []
      : [
          {
            key: keyOf(entry),
            entry: { entry, print: print ?? "" },
            heading,
            text: said?.text.text ?? "",
            mark: said?.mark ?? null,
          },
        ],
  );
  const isCut = entries.some(({ pieces }) => pieces.some(({ text }) => text.cut));
  return { intro: intro.join("\n\n"), notes, isCut };
}

/** These with one of them right before another, or last. One that is not there moves nothing. */
export function placed(notes: readonly Note[], key: string, before: string | null): readonly Note[] {
  const moved = notes.find((one) => one.key === key);
  if (!moved || key === before) return notes;
  const left = notes.filter((one) => one !== moved);
  const at = left.findIndex((one) => one.key === before);
  return left.toSpliced(at < 0 ? left.length : at, 0, moved);
}

export function bornHeading(notes: readonly Note[], at: Date, roll = Math.random()): string {
  const last = hueOf(notes.at(-1)?.heading ?? "");
  const many = HUES.length;
  let picked = Math.floor(roll * many) % many;
  if (picked === last) picked = (picked + 1 + (Math.floor(roll * 1000) % (many - 1))) % many;
  return `${stampOf(at)} · ${HUES[picked]}`;
}
