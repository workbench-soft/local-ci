import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { fixture, stepBody, templates } from "./fixture.mjs";

const workflow = resolve(templates, "../workflows/release.yml");

function historicalCheckout(t, options) {
  const f = fixture(t, options);
  const repo = join(f.root, "repo");
  const scripts = join(repo, ".github/scripts");
  mkdirSync(scripts, { recursive: true });
  function git(...args) {
    const result = f.run("git", args, repo);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  }
  git("init", "-q");
  git("config", "user.name", "Release test");
  git("config", "user.email", "release-test@example.invalid");
  writeFileSync(join(scripts, "release-notes.sh"), "#!/bin/sh\nprintf 'notes\\n'\n", { mode: 0o755 });
  git("add", ".");
  git("commit", "-qm", "Historical source");
  f.env.SHA = git("rev-parse", "HEAD");
  for (const name of ["release-gate.sh", "release-queries.sh"]) {
    copyFileSync(join(templates, name), join(scripts, name));
  }
  git("add", ".");
  git("commit", "-qm", "Current controller");
  f.env.CONTROLLER_SHA = git("rev-parse", "HEAD");
  git("checkout", "--detach", f.env.SHA);
  f.env.TAG = "v2099.1.1.1";
  function step(name) {
    return f.run("bash", ["-eo", "pipefail", "-c", stepBody(workflow, name)], repo);
  }
  const entry = step("Load the controller and check current Checks");
  assert.equal(entry.status, 0, entry.stderr);
  const controller = entry.output.match(/^controller=(.+)$/m)?.[1];
  assert.ok(controller);
  f.env.RELEASE_GATE = join(controller, "release-gate.sh");
  return { entry, step, git, source: f.env.SHA };
}

await test("a historical source uses the current controller and a pending retry blocks writes", (t) => {
  const f = historicalCheckout(t, { checks: "success", next: "pending" });
  assert.match(f.entry.output, /^checks=success$/m);
  const publish = f.step("Recheck Checks and publish the release");
  assert.equal(publish.status, 1, publish.stderr);
  assert.deepEqual(publish.trace, ["checks", "checks"]);
  assert.equal(f.git("rev-parse", "HEAD"), f.source);
  assert.equal(f.git("tag", "--list"), "");
});

await test("a historical source publishes only after both live checks succeed", (t) => {
  const f = historicalCheckout(t, { checks: "success" });
  const publish = f.step("Recheck Checks and publish the release");
  assert.equal(publish.status, 0, publish.stderr);
  assert.deepEqual(publish.trace, ["checks", "checks", "publish:v2099.1.1.1"]);
  assert.equal(f.git("rev-parse", "HEAD"), f.source);
  assert.equal(f.git("tag", "--list"), "");
});
