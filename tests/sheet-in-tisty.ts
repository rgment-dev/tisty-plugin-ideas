import type { TestContext } from "node:test";
import type { Frame } from "playwright-core";
import { args, asked, eventually, kept, nap, opened, SHOWN } from "./ideas.ts";

/**
 * A page of ideas over a sheet Tisty keeps. This is the only file that knows with which calls a sheet is
 * read, written and held: whoever tests what a person sees or loses asks here.
 */
export async function sheetInTisty(t: TestContext, text: string) {
  const ideas = kept(text);
  const page = await opened(t, ideas);
  const { mine, frame, changed } = page;
  const held = () => {
    const last = args(mine, "sheet.hold").at(-1) as { text: string | null } | undefined;
    // Tisty lets go of what it held once the sheet says it.
    return last && last.text !== ideas.sheet.text ? last.text : null;
  };
  return {
    ...page,
    text: () => ideas.sheet.text,
    /** How many times something was written on the sheet. */
    writes: () => asked(mine, "docs.update").filter(({ refused }) => refused === null).length,
    /** The words Tisty still has if this page went now, or null when all of them are on the sheet. */
    held,
    /** Someone else leaves the sheet saying this, and Tisty tells every window. */
    async elsewhere(next: string, windows: readonly Frame[] = [frame]) {
      ideas.write(next);
      for (const one of windows) {
        if (one === frame) await changed();
        else await toldIn(one);
      }
    },
    async anotherWindow() {
      const other = await mine.open("sheet.html");
      return { frame: other, boxes: other.locator(".sticky textarea") };
    },
    /** Waits until nothing typed is left to be written. */
    async settled() {
      await nap();
      await eventually(() => held() === null, "all of it is on the sheet");
    },
  };

  function toldIn(one: Frame) {
    return mine.ask(one, "sheet.changed", {
      doc: SHOWN,
      title: "Ideas",
      pageOfTitle: null,
      today: "2026-12-22",
      writable: true,
    });
  }
}

export type SheetInTisty = Awaited<ReturnType<typeof sheetInTisty>>;
