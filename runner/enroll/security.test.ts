import { strict as assert } from "node:assert";
import { test } from "node:test";
import { configuration } from "./install.ts";
import { cleanEnvironment } from "./command.ts";
import { readCredential, sessionError } from "./session.ts";
import { machineFor } from "./machine.ts";
import type { Enrollment } from "./types.ts";

const credential: Enrollment = {
  id: "session",
  secret: "poll-secret",
  token: "TOKEN_never_print_this",
  login: "member",
  runnerName: "mac-member-123",
  runnerGroup: "Default",
  expiresAt: new Date(Date.now() + 600_000).toISOString(),
};
test("Lite never receives the Android, local or heavy runner labels", () => {
  for (const [platform, arch] of [["darwin", "arm64"], ["win32", "x64"]] as const) {
    const machine = machineFor(platform, arch, "/tmp/test", "lite");
    const config = configuration(machine, credential);
    assert.match(config.args.join(" "), /--labels lite/);
    assert.ok(!config.args.includes('--no-default-labels'));
    assert.ok(!config.args.join(' ').includes('android'));
    assert.match(machineFor(platform, arch, "/tmp/test", "full").tier, /full/);
  }
});
test("only passes the registration secret through the runner secret environment input", () => {
  const result = configuration(machineFor("darwin", "arm64", "/tmp/test user"), credential);
  assert.equal(result.options.env.ACTIONS_RUNNER_INPUT_TOKEN, credential.token);
  assert.ok(!result.args.join(" ").includes(credential.token));
  assert.ok(!result.args.includes("--replace"));
  assert.ok(!result.args.includes("--runasservice"));
});
test("does not forward the operator GitHub credentials or enrollment environment to child processes", () => {
  assert.deepEqual(
    cleanEnvironment({
      PATH: "/bin",
      GH_TOKEN: "secret",
      GITHUB_TOKEN: "secret",
      ACTIONS_RUNNER_INPUT_TOKEN: "secret",
      WBS_ENROLLMENT_SECRET: "secret",
    }),
    { PATH: "/bin" },
  );
});
test("rejects another organization, invalid runner names and expired credentials", () => {
  const valid = { ...credential, status: "ready", org: "workbench-soft" };
  assert.equal(readCredential(valid).login, "member");
  for (const changed of [
    { org: "another-org" },
    { runnerName: "shell; injected" },
    { expiresAt: new Date(0).toISOString() },
    { expiresAt: "invalid" },
    { token: "" },
    { runnerGroup: "Public" },
  ]) {
    assert.throws(() => readCredential({ ...valid, ...changed }), /Invalid or expired/);
  }
});
test("never echoes server response bodies that could contain credentials", () => {
  const message = sessionError({ status: 500, body: { message: credential.token } }).message;
  assert.ok(!message.includes(credential.token));
});
test("rejects unsupported machines and produces independent safe paths for supported platforms", () => {
  assert.throws(() => machineFor("linux"), /supports macOS and Windows/);
  assert.throws(() => machineFor("win32", "arm64"), /Supported computers/);
  assert.match(
    machineFor("win32", "x64", "C:\\Users\\Member").root,
    /actions-runner\\member-runner$/,
  );
  assert.match(machineFor("darwin", "x64", "/Users/Member").root, /actions-runner\/member-runner$/);
});
