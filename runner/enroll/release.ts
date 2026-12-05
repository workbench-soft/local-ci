import type { Architecture, Platform, RunnerAsset } from "./types.ts";

interface Release {
  tag_name?: unknown;
  body?: unknown;
  assets?: { name: string; browser_download_url: string; digest?: string | null }[];
}
export function selectAsset(release: Release, platform: Platform, arch: Architecture): RunnerAsset {
  if (typeof release.tag_name !== "string" || !/^v\d+\.\d+\.\d+$/.test(release.tag_name)) {
    throw new Error("GitHub returned an invalid runner release.");
  }
  const version = release.tag_name.slice(1);
  const name = `actions-runner-${platform}-${arch}-${version}.${platform === "win" ? "zip" : "tar.gz"}`;
  const asset = release.assets?.find((entry) => entry.name === name);
  const url = `https://github.com/actions/runner/releases/download/v${version}/${name}`;
  if (asset?.browser_download_url !== url)
    throw new Error(`No official runner download for ${platform}/${arch}.`);
  const body = typeof release.body === "string" ? release.body : "";
  const legacy = body.match(
    new RegExp(`BEGIN SHA ${platform}-${arch} -->\\s*([a-fA-F0-9]{64})\\s*<`),
  )?.[1];
  const sha256 = asset.digest?.match(/^sha256:([a-fA-F0-9]{64})$/)?.[1] ?? legacy;
  if (!sha256)
    throw new Error("GitHub did not publish a SHA256 for this runner. Download stopped.");
  return { name, url, sha256: sha256.toLowerCase(), version };
}

export async function latestAsset(
  platform: Platform,
  arch: Architecture,
  transport: typeof fetch = fetch,
): Promise<RunnerAsset> {
  const response = await transport("https://api.github.com/repos/actions/runner/releases/latest", {
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
    headers: { Accept: "application/vnd.github+json", "User-Agent": "workbench-runner-setup" },
  });
  if (!response.ok)
    throw new Error(
      `Could not read the official runner release (HTTP ${response.status}). Try again shortly.`,
    );
  return selectAsset((await response.json()) as Release, platform, arch);
}
