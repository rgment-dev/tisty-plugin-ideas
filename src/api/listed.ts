import type { DocCard } from "tisty-api";
import { everyDoc } from "./places.ts";

/** The documents an idea may be filed in, read each time somebody is about to choose one. */
export function listed(changed: () => void) {
  let docs: readonly DocCard[] | null = null;
  let docsFailed = false;
  const read = async () => {
    docsFailed = false;
    try {
      docs = await everyDoc();
    } catch {
      docsFailed = true;
    }
    changed();
  };
  return {
    known: () => ({ docs, docsFailed }),
    want() {
      void read();
      changed();
    },
  };
}
