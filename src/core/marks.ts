import type { IdeaInstead, UiOpenArgs } from "tisty-api";
import type { Marked, Note } from "./board.ts";

const PLAIN = ["wrong", "obsolete", "scratch"] as const;
type Plain = (typeof PLAIN)[number];

const POINTING = { duplicate: "copy", moved: "moved", superseded: "replaced" } as const;
type Pointing = (typeof POINTING)[keyof typeof POINTING];

const plainIn = (reason: string): Plain | undefined => PLAIN.find((one) => one === reason);
const pointingIn = (reason: string): Pointing | undefined =>
  Object.hasOwn(POINTING, reason) ? POINTING[reason as keyof typeof POINTING] : undefined;

/** Who left them all, when it was the same one. */
export function sharedVia(marks: readonly Marked[]): string | null {
  const via = marks[0]?.mark.via;
  return via && marks.every((one) => one.mark.via === via) ? via : null;
}

export const latestOf = (marks: readonly Marked[]): string | undefined =>
  marks
    .map((one) => one.mark.at)
    .sort((one, other) => one.localeCompare(other))
    .at(-1);

export function stamped(iso: string, language: string, now = new Date()): string {
  const at = new Date(iso);
  const time = new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit" }).format(at);
  if (at.toDateString() === now.toDateString()) return time;
  const day = new Intl.DateTimeFormat(language, {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(at);
  return `${day} ${time}`;
}

export interface Known {
  readonly notes: readonly Note[];
  /** Whether the person lets it read their tasks: with no permission, one that is there looks gone. */
  readonly readsTasks: boolean;
}

export type Pointed = { readonly name: string | null; readonly at?: UiOpenArgs } | "gone" | "unread";

function pointed(
  { kind, id, heading, gone, title }: IdeaInstead,
  { notes, readsTasks }: Known,
): Pointed {
  if (heading !== null) {
    const note = notes.find((one) => one.heading === heading);
    return note ? { name: note.text } : "gone";
  }
  if (kind === "task" && !readsTasks) return "unread";
  return gone ? "gone" : { name: title, at: { kind, id } };
}

export type Reason =
  | { readonly why: Plain }
  | { readonly why: Pointing; readonly to: Pointed }
  | { readonly why: null };

/** Why an idea was marked, as data: the words are put to it where it is drawn. */
export function reasonOf({ mark }: Marked, known: Known): Reason {
  const said = mark.reason ?? "";
  const points = pointingIn(said);
  if (points) return { why: points, to: mark.instead ? pointed(mark.instead, known) : "gone" };
  return { why: plainIn(said) ?? null };
}
