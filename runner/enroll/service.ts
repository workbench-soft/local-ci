import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { command } from "./command.ts";
import { startMacService, confirmMacService, restartMacService } from "./mac-service.ts";
import type { Machine } from "./types.ts";

export async function windowsService(machine: Machine, mode: string, quiet = false): Promise<void> {
  await command(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      join(machine.source, "runner", "enroll", "service.ps1"),
      "-RunnerDirectory",
      machine.root,
      "-WorkDirectory",
      machine.work,
      "-Mode",
      mode,
    ],
    { quiet },
  );
}

export async function restartService(machine: Machine): Promise<void> {
  if (machine.platform === 'win') return windowsService(machine, 'Restart');
  await restartMacService(machine);
}

export async function startService(machine: Machine): Promise<void> {
  if (machine.platform === "win") return windowsService(machine, "Start");
  await startMacService(machine);
}

export async function waitForService(
  check: () => Promise<void>,
  sleep: (milliseconds: number) => Promise<unknown> = setTimeout,
): Promise<boolean> {
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      await check();
      return true;
    } catch {
      await sleep(2000);
    }
  }
  return false;
}

export async function confirmLocalListener(machine: Machine, _startedAt: number): Promise<void> {
  // Existing Mac registrations report live local service health, not remote online status.
  if (machine.platform === "osx") return confirmMacService(machine);
  // Task Scheduler can report Ready briefly while Start-ScheduledTask launches the process.
  if (await waitForService(() => windowsService(machine, "Status", true))) return;
  throw new Error(
    `The runner service did not start. Check ${join(machine.root, "_diag")} and rerun setup.`,
  );
}
