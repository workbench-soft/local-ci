import assert from "node:assert/strict";
import { readFile, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { startMacService, confirmMacService } from "./mac-service.ts";
import { serviceFixture } from "./mac-service.fixture.ts";

test("registers a new LaunchAgent and starts it through the user GUI domain", async (t) => {
  const f = await serviceFixture(false);
  t.after(() => rm(f.directory, { recursive: true, force: true }));
  await startMacService(f.machine, f.tools);
  await confirmMacService(f.machine, f.tools);
  assert.deepEqual(
    f.commands.map((entry) => entry[1]),
    [join(f.machine.root, "svc.sh"), "bootstrap"],
  );
  assert.deepEqual(f.commands[1].slice(1), ["bootstrap", "gui/501", f.plistPath]);
});

test("an already-running agent is never reloaded or restarted and needs no fresh log", async (t) => {
  const f = await serviceFixture();
  t.after(() => rm(f.directory, { recursive: true, force: true }));
  await startMacService(f.machine, f.tools);
  await startMacService(f.machine, f.tools);
  await confirmMacService(f.machine, f.tools);
  assert.deepEqual(f.commands, []);
});

test("starts a loaded but stopped agent without the interrupting kickstart -k flag", async (t) => {
  const f = await serviceFixture();
  t.after(() => rm(f.directory, { recursive: true, force: true }));
  f.setState("loaded");
  await startMacService(f.machine, f.tools);
  assert.deepEqual(f.commands, [["/bin/launchctl", "kickstart", `gui/501/${f.plist.Label}`]]);
});

test("repairs missing service markers and runsvc after an interrupted install without restarting", async (t) => {
  const f = await serviceFixture();
  t.after(() => rm(f.directory, { recursive: true, force: true }));
  await rm(join(f.machine.root, ".service"));
  await rm(join(f.machine.root, "runsvc.sh"));
  await startMacService(f.machine, f.tools);
  assert.equal((await readFile(join(f.machine.root, ".service"), "utf8")).trim(), f.plistPath);
  if (process.platform !== "win32")
    assert.equal((await stat(join(f.machine.root, "runsvc.sh"))).mode & 0o777, 0o700);
  assert.deepEqual(f.commands, []);
});

test("restores a missing plist even when an existing service marker remains", async (t) => {
  const f = await serviceFixture();
  t.after(() => rm(f.directory, { recursive: true, force: true }));
  await rm(f.plistPath);
  await startMacService(f.machine, f.tools);
  assert.equal(f.commands.length, 1);
  assert.equal(f.commands[0][2], "install");
});

test("refuses to mutate a LaunchAgent belonging to another runner", async (t) => {
  const f = await serviceFixture();
  t.after(() => rm(f.directory, { recursive: true, force: true }));
  f.plist.WorkingDirectory = "/another/runner";
  await assert.rejects(startMacService(f.machine, f.tools), /does not belong/);
  assert.deepEqual(f.commands, []);
});

test("a loaded but non-running agent never passes the local health check", async (t) => {
  const f = await serviceFixture();
  t.after(() => rm(f.directory, { recursive: true, force: true }));
  f.setState("loaded");
  await assert.rejects(confirmMacService(f.machine, f.tools), /did not start/);
});

test("rejects root sessions before changing service files", async (t) => {
  const f = await serviceFixture();
  t.after(() => rm(f.directory, { recursive: true, force: true }));
  f.tools.uid = 0;
  await assert.rejects(startMacService(f.machine, f.tools), /without sudo/);
  assert.deepEqual(f.commands, []);
});
