import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { verifiedDownload } from "./download.ts";

const bytes = Buffer.from("verified fixture archive");
const asset = {
  name: "runner.zip",
  version: "2.400.0",
  url: "https://github.com/actions/runner/releases/download/v2.400.0/runner.zip",
  sha256: createHash("sha256").update(bytes).digest("hex"),
};
test("publishes a downloaded file only after its checksum is verified", async () => {
  const root = await mkdtemp(join(tmpdir(), "enrollment-test-"));
  try {
    const path = join(root, "runner.zip");
    await verifiedDownload(asset, path, async () => new Response(bytes));
    assert.deepEqual(await readFile(path), bytes);
    assert.deepEqual(await readdir(root), ["runner.zip"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test("removes partial downloads after corruption and rejects credential-bearing redirects", async () => {
  const root = await mkdtemp(join(tmpdir(), "enrollment-test-"));
  try {
    const path = join(root, "runner.zip");
    await assert.rejects(
      verifiedDownload(asset, path, async () => new Response("corrupt")),
      /SHA256 mismatch/,
    );
    assert.deepEqual(await readdir(root), []);
    await assert.rejects(
      verifiedDownload(
        asset,
        path,
        async () =>
          new Response(null, {
            status: 302,
            headers: { Location: "https://evil.example/runner" },
          }),
      ),
      /outside the official/,
    );
    assert.deepEqual(await readdir(root), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test("preserves a pre-existing partial file on failure and success", async () => {
  const root = await mkdtemp(join(tmpdir(), "enrollment-test-"));
  try {
    const path = join(root, "runner.zip");
    const other = path + ".part";
    await writeFile(other, "another download");
    await assert.rejects(
      verifiedDownload(asset, path, async () => new Response("corrupt")),
      /SHA256 mismatch/,
    );
    assert.equal(await readFile(other, "utf8"), "another download");
    assert.deepEqual(await readdir(root), ["runner.zip.part"]);
    await verifiedDownload(asset, path, async () => new Response(bytes));
    assert.deepEqual(await readFile(path), bytes);
    assert.equal(await readFile(other, "utf8"), "another download");
    assert.deepEqual((await readdir(root)).sort(), ["runner.zip", "runner.zip.part"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
