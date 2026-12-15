import { strict as assert } from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { command } from "./command.ts";

test("a setup command that times out reports interruption and retry guidance", async () => {
  await assert.rejects(
    command(process.execPath, ["-e", "setInterval(() => {}, 1000)"], {
      timeout: 50,
      quiet: true,
    }),
    /failed \(exit interrupted\)\. Setup can be run again\./,
  );
});

test("a missing setup tool retains the installation guidance", async () => {
  const directory = await mkdtemp(join(tmpdir(), "wbs-command-test-"));
  try {
    await assert.rejects(
      command(join(directory, "missing-tool.exe"), [], { quiet: true }),
      /Check that the required tool is installed\./,
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("a failed setup command retains its exit code", async () => {
  await assert.rejects(
    command(process.execPath, ["-e", "process.exit(7)"], { quiet: true }),
    /failed \(exit 7\)\. Setup can be run again\./,
  );
});

test("a successful setup command resolves", async () => {
  await command(process.execPath, ["-e", "process.exit(0)"], { quiet: true });
});
