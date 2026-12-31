import { call } from "../../sdk/bridge.ts";
import { boardOf } from "../core/board.ts";
import { readSheet } from "./ideas.ts";
import { everyDoc } from "./places.ts";

const HIGHEST = 9_999;

async function waiting(): Promise<number> {
  const sheets = await everyDoc({ every: { kinds: ["ideas"] } });
  const sheet = sheets.find(({ pageOf, archived }) => pageOf === null && !archived);
  return sheet ? boardOf(await readSheet(sheet.id)).notes.length : 0;
}

/** Keeps beside the row of Ideas how many wait, and tells Tisty only when what it says changes. */
export function rowCounted(labelOf: (count: number) => string | null): () => Promise<void> {
  let said: { count: number; countLabel: string | null } | null = null;
  return async () => {
    const count = Math.min(await waiting(), HIGHEST);
    const countLabel = labelOf(count);
    if (count === said?.count && countLabel === said.countLabel) return;
    await call("ui.setItems", { items: [{ kind: "row", id: "ideas", count, countLabel }] });
    said = { count, countLabel };
  };
}
