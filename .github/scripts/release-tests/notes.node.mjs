import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { fixture, stepBody, templates } from "./fixture.mjs";

const workflow = resolve(templates, "../workflows/release.yml");

function checkout(t, options) {
  const f = fixture(t, options);
  const repo = join(f.root, "repo");
  const scripts = join(repo, ".github/scripts");
  mkdirSync(scripts, { recursive: true });
  function git(...args) {
    const result = f.run("git", args, repo);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    return result.stdout.trim();
  }
  git("init", "-q", "-b", "main");
  git("config", "user.name", "Release test");
  git("config", "user.email", "release-test@example.invalid");
  writeFileSync(join(scripts, "release-notes.sh"), "#!/bin/sh\nprintf 'notes\\n'\n", {
    mode: 0o755,
  });
  git("add", ".");
  git("commit", "-qm", "Release source");
  f.env.SHA = git("rev-parse", "HEAD");
  f.env.TAG = "v2099.1.1.1";
  const origin = join(f.root, "origin");
  git("clone", "-q", "--bare", ".", origin);
  git("remote", "add", "origin", origin);
  function publish() {
    return f.run(
      "bash",
      ["-eo", "pipefail", "-c", stepBody(workflow, "Publish the release notes")],
      repo,
    );
  }
  return { git, publish };
}

for (const checks of ["pending", "failure"]) {
  test(`main releases publish with ${checks} Checks`, (t) => {
    const f = checkout(t, { checks });
    const result = f.publish();
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(result.trace, ["publish:v2099.1.1.1"]);
  });
}

test("a newer main revision blocks publication of stale notes", (t) => {
  const f = checkout(t, { checks: "success" });
  f.git("commit", "--allow-empty", "-qm", "Newer source");
  f.git("push", "origin", "main");
  const result = f.publish();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Skipped superseded release/);
  assert.deepEqual(result.trace, []);
});
