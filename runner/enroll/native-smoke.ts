// GitHub-hosted OS check: download the actual verified release and execute its version command.
// It deliberately creates no registration and needs no organization credential.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { machineFor } from "./machine.ts";
import { latestAsset } from "./release.ts";
import { verifiedDownload } from "./download.ts";
import { command } from "./command.ts";

const machine = machineFor();
// Hosted runners share unauthenticated API limits. Confine the job token to metadata.
const metadataToken = process.env.GITHUB_TOKEN;
delete process.env.GITHUB_TOKEN;
const directory = await mkdtemp(join(tmpdir(), "runner-native-smoke-"));
try {
  const asset = await latestAsset(machine.platform, machine.arch, (url, options) => {
    const headers = new Headers(options?.headers);
    if (metadataToken && url === "https://api.github.com/repos/actions/runner/releases/latest")
      headers.set("Authorization", `Bearer ${metadataToken}`);
    return fetch(url, { ...options, headers });
  });
  const archive = join(directory, asset.name);
  await verifiedDownload(asset, archive);
  if (machine.platform === "osx") await command("/usr/bin/tar", ["-xzf", archive, "-C", directory]);
  else
    await command("powershell.exe", [
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      join(machine.source, "runner", "enroll", "unpack.ps1"),
      "-Archive",
      archive,
      "-Destination",
      directory,
    ]);
  await command(
    join(directory, "bin", `Runner.Listener${machine.platform === "win" ? ".exe" : ""}`),
    ["--version"],
  );
  await command(
    join(directory, "externals", "node24", "bin", machine.platform === "win" ? "node.exe" : "node"),
    ["--version"],
  );
  console.log(`Verified native runner: ${machine.platform}/${machine.arch} ${asset.version}`);
} finally {
  await rm(directory, { recursive: true, force: true });
}
