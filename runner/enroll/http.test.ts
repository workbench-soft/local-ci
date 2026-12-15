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

test("stops an oversized enrollment stream without waiting for its end", async () => {
  let cancelled = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(16_384));
      controller.enqueue(new Uint8Array(1));
    },
    cancel() {
      cancelled = true;
    },
  });
  await assert.rejects(
    request("/health", {}, async () => new Response(stream)),
    /Unexpected enrollment response/,
  );
  assert.equal(cancelled, true);
});

test("decodes split UTF-8 and reports interrupted response bodies safely", async () => {
  const bytes = new TextEncoder().encode('{"message":"é"}');
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const split = bytes.indexOf(0xc3) + 1;
      controller.enqueue(bytes.slice(0, split));
      controller.enqueue(bytes.slice(split));
      controller.close();
    },
  });
  assert.deepEqual((await request("/health", {}, async () => new Response(stream))).body, {
    message: "é",
  });
  const broken = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.error(new Error("private transport details"));
    },
  });
  await assert.rejects(
    request("/health", {}, async () => new Response(broken)),
    { message: "Cannot reach Workbench enrollment. Check your connection and run the command again." },
  );
});
