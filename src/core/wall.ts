import type { Board, Note } from "./board.ts";

/** An idea where it hangs. */
export interface Hung {
  readonly note: Note;
  /** Which one it is among those with its heading. */
  readonly nth: number;
}

export interface Wall {
  readonly intro: string;
  /** As the sheet has them, the oldest first. */
  readonly notes: readonly Note[];
  /** As they are shown, the newest first. */
  readonly hung: readonly Hung[];
}

export function wallOf({ intro, notes }: Board): Wall {
  const hung = notes.map((note, at) => {
    const nth = notes.slice(0, at).filter((one) => one.heading === note.heading).length;
    return { note, nth };
  });
  return { intro, notes, hung: hung.reverse() };
}

/** What goes where when one is taken to the place of another, or null when there is nowhere to take it. */
export function carried(
  hung: readonly Hung[],
  from: number,
  to: number,
): { readonly note: Note; readonly before: Note | null } | null {
  const [one, there] = [hung[from], hung[to]];
  if (from === to || !one || !there) return null;
  // The sheet goes the other way round, so what hangs right before it is what comes after it there.
  const before = from < to ? there : hung[to - 1];
  return { note: one.note, before: before?.note ?? null };
}
