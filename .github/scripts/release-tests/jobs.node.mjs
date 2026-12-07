import assert from "node:assert/strict";
import { test } from "node:test";
import { job, runGate } from "./fixture.mjs";

for (const state of ["failure", "pending"]) {
  await test(`a ${state} matrix leg on the second API page blocks publication`, (t) => {
    const first = [
      job("build / build (arm64)"),
      job("publish / publish", "skipped"),
      ...Array.from({ length: 98 }, (_, index) => job(`unrelated ${index}`)),
    ];
    const second = [
      job("build / build (x64)", state, state === "pending" ? "queued" : "completed"),
    ];
    const result = runGate(t, {
      mode: "build",
      checks: "success",
      pages: [{ jobs: first }, { jobs: second }],
    });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(result.output, "");
    assert.deepEqual(result.trace, ["checks", "releases", "jobs"]);
  });
}
