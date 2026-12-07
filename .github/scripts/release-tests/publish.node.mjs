import assert from "node:assert/strict";
import { test } from "node:test";
import { job, runGate } from "./fixture.mjs";

for (const event of ["push", "workflow_dispatch", "workflow_run"]) {
  for (const checks of [
    "success",
    "pending",
    "failure",
    "timed_out",
    "none",
    "cancelled",
    "skipped",
  ]) {
    await test(`${event} publication uses current ${checks} Checks`, (t) => {
      const result = runGate(t, {
        mode: "publish",
        event,
        checks,
        jobs: [job("build / build"), job("publish / publish")],
      });
      assert.equal(result.status, 0, result.stderr);
      const run = event === "workflow_run" ? "8" : "15";
      assert.equal(result.output, checks === "success" ? `run=${run}\n` : "");
      assert.ok(!result.trace.includes("sleep"));
    });
  }
}

for (const checks of ["success", "pending", "failure", "none", "cancelled", "skipped"]) {
  await test(`the final write barrier requires current success, received ${checks}`, (t) => {
    const result = runGate(t, { mode: "ready", checks });
    assert.equal(result.status, checks === "success" ? 0 : 1, result.stderr);
    assert.equal(result.output, "");
    assert.deepEqual(result.trace, ["checks"]);
  });
}

await test("latest trusted run wins over an older green result and newer PR runs", (t) => {
  const runs = [
    { id: 8, event: "push", status: "completed", conclusion: "success" },
    { id: 9, event: "workflow_dispatch", status: "queued", conclusion: null },
    { id: 10, event: "pull_request", status: "completed", conclusion: "success" },
  ];
  const result = runGate(t, { mode: "checks", runs });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.output, "checks=pending\n");
});
