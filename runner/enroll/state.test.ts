import { strict as assert } from "node:assert";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { acquireLock } from "./lock.ts";
import { readRegistration, writeEnvironment } from "./environment.ts";
import { machineFor } from "./machine.ts";

test("prevents concurrent setup and releases the lock after completion", async () => {
  const root = await mkdtemp(join(tmpdir(), "enrollment-test-"));
  try {
    const path = join(root, "setup.lock");
    const release = await acquireLock(path);
    await assert.rejects(acquireLock(path), /already running/);
    await release();
    const again = await acquireLock(path);
    await again();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test("keeps an existing organization registration and refuses foreign or partial state", async () => {
  const root = await mkdtemp(join(tmpdir(), "enrollment-test-"));
  try {
    assert.equal(await readRegistration(root), null);
    const saved = {
      agentId: 42,
      agentName: "mac-member",
      gitHubUrl: "https://github.com/workbench-soft",
    };
    await writeFile(join(root, ".runner"), JSON.stringify(saved));
    await assert.rejects(readRegistration(root), /incomplete/);
    await writeFile(join(root, ".credentials"), "{}");
    assert.deepEqual(await readRegistration(root), saved);
    await writeFile(
      join(root, ".runner"),
      JSON.stringify({ ...saved, gitHubUrl: "https://github.com/other" }),
    );
    await assert.rejects(readRegistration(root), /valid Workbench/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test("Lite can persist a runner environment without Android or mise", async () => {
  const root = await mkdtemp(join(tmpdir(), "enrollment-lite-"));
  try {
    const machine = { ...machineFor("darwin", "arm64", root, "lite"), root, work: join(root, "_work") };
    await writeEnvironment(machine, { PATH: "/bin", GH_TOKEN: "hidden" });
    const env = await readFile(join(root, ".env"), "utf8");
    assert.ok(!env.includes("hidden") && env.includes("PATH=/bin"));
  } finally { await rm(root, { recursive: true, force: true }); }
});
test("persists only the toolchain allowlist and never an operator or enrollment token", async () => {
  const root = await mkdtemp(join(tmpdir(), "enrollment-test-"));
  try {
    const machine = { ...machineFor("darwin", "arm64", root), root, work: join(root, "_work") };
    await writeEnvironment(machine, {
      PATH: "/bin",
      MISE_DATA_DIR: "/mise",
      ANDROID_HOME: "/android",
      GH_TOKEN: "must-not-persist",
      WBS_ENROLLMENT_SECRET: "must-not-persist",
    });
    const content = await readFile(join(root, ".env"), "utf8");
    assert.ok(!content.includes("must-not-persist"));
    assert.match(content, /MISE_DATA_DIR=\/mise/);
    assert.match(content, /^PATH=\/bin$/m);
    assert.equal(await readFile(join(root, ".path"), "utf8"), "/bin");
    await assert.rejects(
      writeEnvironment(machine, {
        PATH: "/bin\ninjected=1",
        MISE_DATA_DIR: "/mise",
        ANDROID_HOME: "/android",
      }),
      /newline/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
