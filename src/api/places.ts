import type { DocCard, DocsListArgs, UiOpenArgs } from "tisty-api";
import { call, unminded } from "../../sdk/bridge.ts";

export async function everyDoc(which: Omit<DocsListArgs, "after"> = {}): Promise<readonly DocCard[]> {
  const found: DocCard[] = [];
  let after: string | null = null;
  do {
    const { items, next }: { items: readonly DocCard[]; next: string | null } = await call(
      "docs.list",
      after === null ? which : { ...which, after },
    );
    found.push(...items);
    after = next;
  } while (after !== null);
  return found;
}

/** Asked apart: the permissions a page is told do not say which of the two to write it has. */
export async function writesDiary(): Promise<boolean> {
  const asked = { method: "docs.moveEntry", reach: { kind: "diary" } };
  const { lacks } = await call("permissions.check", asked);
  return lacks?.permission !== "docs.write";
}

export const openThere = (at: UiOpenArgs): void => unminded(call("ui.open", at));
