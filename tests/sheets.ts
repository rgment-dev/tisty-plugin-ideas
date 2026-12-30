/** A sheet put together from its parts, so that what must stay as it was is known without reading Markdown. */
export interface Written {
  readonly name: string;
  /** What goes before the first idea. */
  readonly head: string;
  /** Each idea as it is written, the oldest first, with no blank line after it. */
  readonly ideas: readonly string[];
  /** What goes between one part and the next. */
  readonly between: string;
  readonly end: string;
}

export const whole = ({ head, ideas, between, end }: Written): string =>
  [head, ...ideas].join(between) + end;

const quoted = (heading: string, ...lines: readonly string[]) =>
  [`> [!IDEA] ${heading}`, ...lines.map((line) => (line ? `> ${line}` : ">"))].join("\n");

const BREAD = quoted("2026-12-20 09:30 · teal", "Bread");
const TRIP = quoted("2026-12-21 10:15 · coral", "Tickets for July   ", "", "and a map");
const MILK = quoted("2026-12-22 08:00 · lime · right", "Milk, ñandú y 🚀");
const POEM = quoted("2026-12-21 12:00 · blue", "<pre>", "one", "", "", "  two", "", "</pre>");
const TITLE = "# Ideas";

const sheet = (name: string, more: Partial<Written> = {}): Written => ({
  name,
  head: TITLE,
  ideas: [BREAD, TRIP, MILK],
  between: "\n\n",
  end: "\n",
  ...more,
});

const over = (all: string, ending: string) => all.replaceAll("\n", ending);

function endingIn(ending: string, one: Written): Written {
  const { head, ideas, between, end } = one;
  return {
    ...one,
    head: over(head, ending),
    ideas: ideas.map((idea) => over(idea, ending)),
    between: over(between, ending),
    end: over(end, ending),
  };
}

export const PLAIN = sheet("lines that end in a line feed");

/** Its blank lines are inside a block of HTML, where each one is seen. */
export const PREFORMATTED = sheet("blank lines inside a pre", { ideas: [BREAD, MILK, POEM] });

/** Sheets as Tisty and the wall leave them. */
export const TIDY: readonly Written[] = [
  PLAIN,
  endingIn("\r\n", sheet("lines that end in a carriage return and a line feed")),
  sheet("ideas that say the same", { ideas: [BREAD, MILK, BREAD, BREAD] }),
  sheet("ideas with one heading and other words", {
    ideas: [BREAD, BREAD.replace("Bread", "Butter"), MILK],
  }),
  sheet("code inside an idea", {
    ideas: [
      BREAD,
      quoted("2026-12-21 11:00 · pink", "```md", "> [!IDEA] not one", "", "  two  spaces", "```"),
      quoted("2026-12-21 11:01 · blue", "~~~", "left open"),
      MILK,
    ],
  }),
  PREFORMATTED,
  sheet("words before the first idea", {
    head: [
      "---",
      "view: notes",
      "brainstorm: on",
      "---",
      "",
      TITLE,
      "",
      "Loose words,   with spaces.",
      "",
      "```",
      "> [!IDEA] 2026-12-01 09:00 · pink",
      "> as code",
      "```",
    ].join("\n"),
  }),
  sheet("ideas written by hand", {
    ideas: [
      "> [!idea] 2026-12-20 09:30 · teal\n>no space after the mark",
      "  > [!Idea] 2026-12-21 10:15 · coral\n  > indented",
      "> [!IDEA]\n> no heading",
      "> [!IDEA] Groceries\n> a lazy line\ngoes on without the mark",
      MILK,
    ],
  }),
  sheet("words loose after an idea", { ideas: [BREAD, `${TRIP}\n\nLoose after it.`, MILK] }),
  sheet("an idea with no words and one past the limit", {
    ideas: ["> [!IDEA] 2026-12-20 09:30 · teal", quoted("2026-12-21 · pink", "long ".repeat(60).trim()), MILK],
  }),
];

/** Sheets that came from elsewhere, whose spaces and endings are nobody's to mend. */
export const LOOSE: readonly Written[] = [
  sheet("endings of both kinds", { ideas: [BREAD, over(TRIP, "\r\n"), MILK] }),
  sheet("ideas with more than one line between", { between: "\n\n\n" }),
  sheet("no line at the end", { end: "" }),
  sheet("many lines at the end", { end: "\n\n\n" }),
  sheet("a byte order mark", { head: `\uFEFF${TITLE}` }),
];
