import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { root } from "./macos-fixture.mjs";

test("the macOS stage never uses literal backslash-t as indentation", () => {
  const script = readFileSync(join(root, "runner/setup/macos.sh"), "utf8");
  assert.doesNotMatch(script, /^\\t/m);
});
