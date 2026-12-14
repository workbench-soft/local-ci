import { strict as assert } from "node:assert";
import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { planEnvironment } from "./environment-plan.ts";
import { writeEnvironment } from "./environment.ts";
import { machineFor } from "./machine.ts";

const fullInput = { PATH: "/bin", MISE_DATA_DIR: "/mise", ANDROID_HOME: "/android" };

test("plans the Full Windows cleanup hook and excludes untrusted overrides", () => {
  const machine = machineFor("win32", "x64", tmpdir(), "full");
  const plan = planEnvironment(machine, {
    ...fullInput,
    GH_TOKEN: "hidden",
    ACTIONS_RUNNER_HOOK_JOB_STARTED: "untrusted",
  });
  assert.equal(plan.path, fullInput.PATH);
  assert.equal(plan.hook, join(machine.root, "clean-work-windows.sh"));
  assert.equal(plan.variables.ACTIONS_RUNNER_HOOK_JOB_STARTED, plan.hook);
  assert.equal(plan.variables.RUNNER_TOOL_CACHE, join(machine.root, "_tool"));
  assert.equal(plan.variables.GH_TOKEN, undefined);
});

test("does not plan a Full Windows hook for Lite or Mac", () => {
  for (const machine of [
    machineFor("win32", "x64", tmpdir(), "lite"),
    machineFor("darwin", "arm64", tmpdir(), "full"),
  ]) {
    const plan = planEnvironment(machine, fullInput);
    assert.equal(plan.hook, undefined);
    assert.equal(plan.variables.ACTIONS_RUNNER_HOOK_JOB_STARTED, undefined);
  }
});

test("rejects invalid tool paths before creating runner directories", async () => {
  const root = await mkdtemp(join(tmpdir(), "runner-environment-plan-"));
  const machine = { ...machineFor("darwin", "arm64", root, "full"), root, work: join(root, "_work") };
  try {
    await assert.rejects(writeEnvironment(machine, { ...fullInput, PATH: "/bin\ninjected=1" }), /newline/);
    await assert.rejects(access(machine.work), { code: "ENOENT" });
    await assert.rejects(access(join(root, "_tool")), { code: "ENOENT" });
    await assert.rejects(access(join(root, ".env")), { code: "ENOENT" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
