import { strict as assert } from "node:assert";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { acquireLock } from "./lock.ts";

test("only one concurrent installer can recover an abandoned lock", async () => {
  const child = spawn(process.execPath, ["-e", ""], { stdio: "ignore" });
  await once(child, "exit");
  const root = await mkdtemp(join(tmpdir(), "runner-lock-test-"));
  try {
    const path = join(root, "setup.lock");
    await writeFile(path, String(child.pid));
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => acquireLock(path)));
    const winners = results.filter((result) => result.status === "fulfilled");
    assert.equal(winners.length, 1);
    assert.equal(await readFile(path, "utf8"), String(process.pid));
    await assert.rejects(acquireLock(path), /already running/);
    await winners[0].value();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
