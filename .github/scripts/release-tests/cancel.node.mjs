import assert from "node:assert/strict";
import { test } from "node:test";
import { runGate } from "./fixture.mjs";

for (const checks of ["success", "pending", "none", "skipped", "cancelled", "neutral"]) {
  await test(`stale failure does not cancel when current Checks is ${checks}`, (t) => {
    const result = runGate(t, { checks });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.deepEqual(
      result.trace.filter((call) => call !== "sleep"),
      ["releases", "checks", "checks"],
    );
  });
}

for (const checks of ["failure", "timed_out"]) {
  await test(`current ${checks} cancels with a fresh check before each target`, (t) => {
    const result = runGate(t, { checks });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.deepEqual(
      result.trace.filter((call) => call !== "sleep"),
      ["releases", "checks", "cancel:8", "checks", "cancel:7"],
    );
  });
}

for (const apiFail of ["checks", "releases"]) {
  await test(`${apiFail} API failure cannot cancel from its error body`, (t) => {
    const result = runGate(t, { apiFail });
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.equal(result.trace.filter((call) => call === apiFail).length, 4);
    assert.ok(result.trace.every((call) => !call.startsWith("cancel:")));
  });
}

await test("a rerun beginning between cancellation targets protects the next build", (t) => {
  const result = runGate(t, { checks: "failure", next: "pending" });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(
    result.trace.filter((call) => call !== "sleep"),
    ["releases", "checks", "cancel:8", "checks"],
  );
});

await test("no unfinished release needs no extra Checks lookup", (t) => {
  const result = runGate(t, { empty: true });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(
    result.trace.filter((call) => call !== "sleep"),
    ["releases"],
  );
});

await test("a successful retry discards the failed response and preserves a green build", (t) => {
  const result = runGate(t, { checks: "success", apiFail: "once" });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(
    result.trace.filter((call) => call !== "sleep"),
    ["releases", "checks", "checks", "checks"],
  );
  assert.ok(!result.stdout.includes("failed response body"));
});

await test("checks output normalizes CRLF only after a successful retry", (t) => {
  const result = runGate(t, { mode: "checks", checks: "success", apiFail: "once" });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(result.output, "checks=success\n");
});

await test("failed checks lookup writes no gate output", (t) => {
  const result = runGate(t, { mode: "checks", apiFail: "checks" });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.equal(result.output, "");
});
