/** How Tisty reads and writes a sheet of ideas, as far as these tests need it. */
export interface Note {
  readonly heading: string;
  readonly text: string;
}

export type Block = readonly string[];

interface Cut {
  readonly ending: string;
  readonly head: readonly string[];
  readonly blocks: readonly Block[];
}

const OPENER = /^\s*>\s*\[!idea\](.*)$/is;
const FENCE = /^[> \t]*(```|~~~)/;
const QUOTED = /^\s*>/;

function cut(body: string): Cut {
  const head: string[] = [];
  const blocks: string[][] = [];
  let fenced = false;
  let fencedInQuote = false;
  let quoting = false;
  for (const line of body.split(/\r?\n/)) {
    const quoted = QUOTED.test(line);
    // Markdown ends a fence opened inside a quote where the quote ends, closed or not.
    if (fenced && fencedInQuote && !quoted) fenced = false;
    const opens = !fenced && !quoting && OPENER.test(line);
    if (FENCE.test(line)) {
      fencedInQuote = !fenced && quoted;
      fenced = !fenced;
    }
    quoting = quoted;
    if (opens) blocks.push([line]);
    else (blocks.at(-1) ?? head).push(line);
  }
  return { ending: body.includes("\r\n") ? "\r\n" : "\n", head, blocks };
}

const noteOf = (block: readonly string[]): Note => ({
  heading: (OPENER.exec(block[0])?.[1] ?? "").trim(),
  text: block
    .slice(1)
    .map((line) => line.replace(/^\s*> ?/, ""))
    .join("\n")
    .trim(),
});

export const blockOf = ({ heading, text }: Note): string[] => [
  `> [!IDEA] ${heading}`,
  ...(text ? text.split("\n").map((line) => (line ? `> ${line}` : ">")) : []),
  "",
];

function sewn({ ending, head, blocks }: Cut): string {
  const spaced = blocks.map((block, at) =>
    at < blocks.length - 1 && block.at(-1) !== "" ? [...block, ""] : block,
  );
  const lines = [...head, ...spaced.flat()];
  while (lines.length && lines.at(-1) === "") lines.pop();
  return `${lines.join(ending)}${ending}`;
}

export const notesOf = (body: string): Note[] => cut(body).blocks.map(noteOf);

export function introOf(body: string): string {
  const { head } = cut(body);
  const closes =
    head[0]?.trim() === "---"
      ? head.findIndex((line, at) => at > 0 && /^(---|\.\.\.)$/.test(line.trim()))
      : -1;
  const rest = head.slice(closes + 1);
  const title = rest.findIndex((line) => line.startsWith("# "));
  return rest
    .slice(title + 1)
    .join("\n")
    .trim();
}

/** The sheet with its ideas as `to` leaves them. */
export function rewritten(body: string, to: (blocks: readonly Block[]) => readonly Block[]): string {
  const sheet = cut(body);
  return sewn({ ...sheet, blocks: to(sheet.blocks) });
}
