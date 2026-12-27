import { en, type Words } from "./en.ts";
import { es } from "./es.ts";
import { fr } from "./fr.ts";

export type { Words } from "./en.ts";

export function wordsIn(language: string): Words {
  if (language.startsWith("es")) return es;
  if (language.startsWith("fr")) return fr;
  return en;
}

export const filled = (words: string, said: string | number, gap = "n"): string =>
  words.replace(`{{${gap}}}`, () => String(said));

export const waiting = (count: number, words: Words): string | null => {
  if (count === 0) return null;
  return count === 1 ? words.oneWaits : filled(words.manyWait, count);
};
