import { createHash } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdtemp, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";
import type { RunnerAsset } from "./types.ts";

const downloadHosts = new Set([
  "github.com",
  "release-assets.githubusercontent.com",
  "objects.githubusercontent.com",
]);
export async function verifiedDownload(
  asset: RunnerAsset,
  destination: string,
  transport: typeof fetch = fetch,
): Promise<void> {
  const hash = createHash("sha256");
  const temporary = await mkdtemp(join(dirname(destination), ".runner-download-"));
  const partial = join(temporary, "archive");
  let size = 0;
  try {
    let url = asset.url;
    let response: Response | undefined;
    for (let redirects = 0; redirects < 6; redirects++) {
      const parsed = new URL(url);
      if (
        parsed.protocol !== "https:" ||
        !downloadHosts.has(parsed.hostname) ||
        parsed.username ||
        parsed.password
      ) {
        throw new Error("Runner download redirected outside the official GitHub hosts.");
      }
      response = await transport(url, { redirect: "manual", signal: AbortSignal.timeout(600_000) });
      if (![301, 302, 303, 307, 308].includes(response.status)) break;
      const location = response.headers.get("Location");
      await response.body?.cancel();
      if (!location) throw new Error("Invalid runner download redirect.");
      url = new URL(location, url).href;
    }
    if (!response?.ok || !response.body)
      throw new Error("The official runner download failed. Run setup again.");
    const inspect = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        size += chunk.length;
        if (size > 600 * 1024 * 1024)
          return callback(new Error("Runner archive exceeds the allowed download size."));
        hash.update(chunk);
        callback(null, chunk);
      },
    });
    await pipeline(
      Readable.fromWeb(response.body as ReadableStream),
      inspect,
      createWriteStream(partial, { flags: "wx", mode: 0o600 }),
    );
    if (hash.digest("hex") !== asset.sha256)
      throw new Error("Runner SHA256 mismatch. Nothing from this download was installed.");
    await rename(partial, destination);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}
