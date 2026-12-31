import type { DocCard } from "tisty-api";
import type { Note } from "../core/board.ts";
import type { Words } from "../words/index.ts";
import { type Docs, filing } from "./filing.ts";

export interface Answers {
  toDoc(note: Note, doc: DocCard, title: string): void;
  toToday(note: Note): void;
  toDay(note: Note, day: string): void;
  /** The documents are needed: somebody is about to choose one. */
  wantsDocs(): void;
}

export function questions(answers: Answers, changed: () => void) {
  let filed: ReturnType<typeof filing> | null = null;
  // Closed before it is taken off the page, or the focus would not go back to what opened it.
  const closeFiling = () => {
    filed?.box.close();
    filed = null;
    changed();
  };

  return {
    boxes: () => [filed?.box ?? null],
    update(docs: Docs, words: Words) {
      filed?.update(docs, words);
    },
    file(note: Note, sheet: string, today: string | null) {
      const mine = filing(note.text, sheet, today, {
        close: closeFiling,
        toToday: () => {
          closeFiling();
          answers.toToday(note);
        },
        toDay: (day) => {
          closeFiling();
          answers.toDay(note, day);
        },
        toDoc: (doc, name) => {
          closeFiling();
          answers.toDoc(note, doc, name);
        },
      });
      filed = mine;
      answers.wantsDocs();
      changed();
      mine.box.showModal();
    },
  };
}
