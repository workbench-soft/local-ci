import { strict as assert } from "node:assert";
import { test } from "node:test";
import { request, requireReady } from "./http.ts";

test("checks health without credentials and rejects an unconfigured service", async () => {
  await requireReady(async (url, options) => {
    assert.equal(url, "https://runners.workbench-soft.com/health");
    assert.equal((options?.headers as Record<string, string>).Authorization, undefined);
    return Response.json({ ready: true });
  });
  await assert.rejects(
    requireReady(async () => Response.json({ ready: false }, { status: 503 })),
    /one-time GitHub App/,
  );
});
test("polling credentials stay in Authorization, never in a URL or redirected request", async () => {
  await request("/v1/enrollments/1234567890123456", { secret: "private" }, async (url, options) => {
    assert.ok(!String(url).includes("private"));
    assert.equal(options?.redirect, "error");
    assert.equal((options?.headers as Record<string, string>).Authorization, "Bearer private");
    return Response.json({ status: "pending" }, { status: 202 });
  });
});
test("rejects endpoint injection, HTML login walls, oversized responses and network failures", async () => {
  await assert.rejects(request("//evil.example"), /Invalid enrollment endpoint/);
  await assert.rejects(
    request("/health", {}, async () => new Response("<html>login</html>")),
    /valid response/,
  );
  await assert.rejects(
    request("/health", {}, async () => new Response("x".repeat(20_000))),
    /Unexpected/,
  );
  await assert.rejects(
    request("/health", {}, async () => {
      throw new Error("secret");
    }),
    /Cannot reach/,
  );
});
