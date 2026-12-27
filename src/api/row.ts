import type { DocRead } from "tisty-api";
import { call, Refused } from "../../sdk/bridge.ts";
import { notesOf } from "../core/board.ts";
import { readSheet } from "./ideas.ts";
import { everyDoc } from "./places.ts";

const HIGHEST = 9_999;

/** Keeps beside the row of Ideas how many wait, and tells Tisty only when what it says changes. */
export function rowCounted(labelOf: (count: number) => string | null): () => Promise<void> {
  let sheet: string | null = null;
  let said: { count: number; countLabel: string | null } | null = null;

  const known = async (): Promise<DocRead | null> => {
    if (sheet === null) return null;
    try {
      const read = await readSheet(sheet);
      return read.archived || read.kind !== "ideas" ? null : read;
    } catch (why) {
      if (why instanceof Refused && why.why === "missing") return null;
      throw why;
    }
  };
  const looked = async (): Promise<DocRead | null> => {
    const found = (await everyDoc()).find(
      ({ kind, pageOf, archived }) => kind === "ideas" && pageOf === null && !archived,
    );
    sheet = found?.id ?? null;
    return known();
  };

  return async () => {
    const read = (await known()) ?? (await looked());
    const count = Math.min(read ? notesOf(read.body.text).length : 0, HIGHEST);
    const countLabel = labelOf(count);
    if (count === said?.count && countLabel === said.countLabel) return;
    await call("ui.setItems", { items: [{ kind: "row", id: "ideas", count, countLabel }] });
    said = { count, countLabel };
  };
}
