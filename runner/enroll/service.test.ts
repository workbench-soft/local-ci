import assert from "node:assert/strict";
import test from "node:test";
import { waitForService } from "./service.ts";

test("waits for a task still transitioning from Ready to Running", async () => {
  let attempts = 0;
  const delays: number[] = [];
  const result = await waitForService(
    async () => {
      attempts++;
      if (attempts < 3) throw new Error("The runner task is Ready");
    },
    async (milliseconds) => {
      delays.push(milliseconds);
    },
  );
  assert.equal(result, true);
  assert.equal(attempts, 3);
  assert.deepEqual(delays, [2000, 2000]);
});

test("a persistently stopped task never passes local service health", async () => {
  let attempts = 0;
  const result = await waitForService(
    async () => {
      attempts++;
      throw new Error("Task is not running");
    },
    async () => {},
  );
  assert.equal(result, false);
  assert.equal(attempts, 30);
});
