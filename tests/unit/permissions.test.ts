import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const { permissions } = JSON.parse(
  readFileSync(new URL("../../manifest.json", import.meta.url), "utf8"),
) as { permissions: { id: string; required: boolean; kind?: string; event?: string }[] };

// One more would leave the plugin closed after an update until the person answers for it.
test("the plugin asks for nothing it did not ask for before", () => {
  const known = [
    "ui.sheets-others ideas",
    "docs.read",
    "docs.write",
    "docs.write diary",
    "docs.locked",
    "tasks.write",
    "tasks.read",
    "ui.open",
    "ui.capture",
    "events.hear docs",
  ];
  const asked = permissions.map(({ id, kind, event }) => [id, kind ?? event].filter(Boolean).join(" "));
  assert.deepEqual(asked.filter((one) => !known.includes(one)), []);
});

test("only the wall, and reading and writing what hangs on it, cannot be taken from it", () => {
  const needed = permissions.flatMap(({ id, required }) => (required ? [id] : []));
  assert.deepEqual(needed, ["ui.sheets-others", "docs.read", "docs.write", "docs.write"]);
});
