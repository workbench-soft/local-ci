import assert from "node:assert/strict";
import { test } from "node:test";
import { job, runGate } from "./fixture.mjs";

for (const build of ["build", "build / build"]) {
  for (const state of ["skipped", "success", "failure", "timed_out", "cancelled"]) {
    await test(`${build} recovers after a completed ${state} publisher`, (t) => {
      const publish = build.replaceAll("build", "publish");
      const result = runGate(t, {
        mode: "build",
        checks: "success",
        jobs: [job(build), job(publish, state)],
      });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.output, "run=8\n");
      assert.deepEqual(result.trace, ["checks", "releases", "jobs", "jobs", "checks"]);
    });
  }
}

for (const state of ["failure", "timed_out", "cancelled", "skipped", "pending"]) {
  await test(`a ${state} build or native gate prevents publication`, (t) => {
    const build = job("build / build", state, state === "pending" ? "in_progress" : "completed");
    const result = runGate(t, {
      mode: "build",
      checks: "success",
      jobs: [build, job("publish", "skipped")],
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.output, "");
    assert.deepEqual(result.trace, ["checks", "releases", "jobs"]);
  });
}

for (const state of ["failure", "pending", "cancelled"]) {
  await test(`one green matrix leg cannot hide another ${state} leg`, (t) => {
    const jobs = [
      job("build / build (arm64)"),
      job("build / build (x64)", state, state === "pending" ? "queued" : "completed"),
      job("publish / publish", "skipped"),
    ];
    const result = runGate(t, { mode: "build", checks: "success", jobs });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.output, "");
    assert.ok(!result.trace.includes("sleep"));
  });
}

await test("an active publisher owns its build without holding the callback runner", (t) => {
  const result = runGate(t, {
    mode: "build",
    checks: "success",
    jobs: [job("build"), job("publish", null, "queued")],
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.output, "");
  assert.deepEqual(result.trace, ["checks", "releases", "jobs", "jobs"]);
});

await test("a retry starting during producer lookup blocks the callback", (t) => {
  const result = runGate(t, {
    mode: "build",
    checks: "success",
    next: "pending",
    jobs: [job("build"), job("publish", "success")],
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.output, "");
  assert.equal(result.trace.filter((call) => call === "checks").length, 2);
});

await test("no producer emits no cache identity", (t) => {
  const result = runGate(t, { mode: "build", checks: "success", empty: true });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.output, "");
});

await test("failed job metadata cannot be mistaken for successful native acceptance", (t) => {
  const result = runGate(t, { mode: "build", checks: "success", apiFail: "jobs" });
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.output, "");
  assert.equal(result.trace.filter((call) => call === "jobs").length, 4);
});
