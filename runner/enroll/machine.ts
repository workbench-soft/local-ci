import { homedir, hostname } from "node:os";
import { dirname, posix, win32 } from "node:path";
import { fileURLToPath } from "node:url";
import type { Machine } from "./types.ts";

export function machineFor(
  platform = process.platform,
  architecture = process.arch,
  home = homedir(),
  tier = process.env.WBS_RUNNER_PROFILE ?? 'full',
): Machine {
  if (platform !== "darwin" && platform !== "win32")
    throw new Error(
      "This installer supports macOS and Windows. Linux runners use the existing Oracle installer.",
    );
  if (
    !["x64", "arm64"].includes(architecture) ||
    (platform === "win32" && architecture !== "x64")
  ) {
    throw new Error(
      "Supported computers: Intel or Apple Silicon Mac, and 64-bit Intel/AMD Windows.",
    );
  }
  if (tier !== 'lite' && tier !== 'full') throw new Error('Invalid runner profile.');
  const windows = platform === "win32";
  const root = (windows ? win32.join : posix.join)(home, "actions-runner", "member-runner");
  return {
    platform: windows ? "win" : "osx",
    arch: architecture as "x64" | "arm64",
    machineName:
      hostname()
        .replace(/[^a-zA-Z0-9_.-]/g, "-")
        .slice(0, 48) || "workbench-computer",
    root,
    work: windows
      ? win32.join(process.env.SystemDrive ?? "C:", "ci", "member")
      : posix.join(root, "_work"),
    source: dirname(dirname(dirname(fileURLToPath(import.meta.url)))),
    tier,
  };
}

export function installPlan(machine: Machine): string[] {
  return [
    `Organization: workbench-soft`,
    `Platform: ${machine.platform}/${machine.arch}`,
    `Runner folder: ${machine.root}`,
    `Work folder: ${machine.work}`,
    "Concurrency: one job",
    `Profile: ${machine.tier}; rerun after freeing space to upgrade Lite`,
    `Labels: ${machine.tier === 'lite' ? 'lite only (no default OS labels)' : 'self-hosted, OS/arch, local, android' + (machine.platform === 'win' ? ', heavy' : '')}`,
    machine.platform === "win"
      ? "Startup: scheduled task at boot, as this user with limited rights"
      : "Startup: launchd agent while this user is signed in",
    "Authentication: browser GitHub sign-in and active organization membership",
  ];
}
