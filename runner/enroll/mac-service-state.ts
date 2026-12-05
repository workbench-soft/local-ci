import { execFile } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import { promisify } from "node:util";
import { command, cleanEnvironment } from "./command.ts";
import type { Machine } from "./types.ts";

export interface MacServiceRuntime {
  home: string;
  uid: number;
  capture: (program: string, args: string[]) => Promise<string>;
  run: typeof command;
  sleep: (milliseconds: number) => Promise<unknown>;
}
export const runtime = (): MacServiceRuntime => ({
  home: homedir(),
  uid: process.getuid!(),
  run: command,
  sleep: setTimeout,
  capture: async (program, args) =>
    (
      await promisify(execFile)(program, args, {
        env: cleanEnvironment(),
        timeout: 10_000,
        maxBuffer: 65_536,
      })
    ).stdout,
});
export const exists = async (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

export async function descriptor(machine: Machine, tools: MacServiceRuntime) {
  if (tools.uid === 0) throw new Error("Run the Mac installer as your normal user, without sudo.");
  const script = await readFile(join(machine.root, "svc.sh"), "utf8");
  const label = script.match(
    /^SVC_NAME="(actions\.runner\.workbench-soft\.[a-zA-Z0-9_.-]+)"$/m,
  )?.[1];
  if (!label || label.length > 150)
    throw new Error("The Mac runner service configuration is invalid.");
  const plist = join(tools.home, "Library", "LaunchAgents", `${label}.plist`);
  const marker = join(machine.root, ".service");
  if ((await exists(marker)) && (await readFile(marker, "utf8")).trim() !== plist) {
    throw new Error("This runner points to another LaunchAgent. Its service was left unchanged.");
  }
  return { label, plist, marker, domain: `gui/${tools.uid}`, target: `gui/${tools.uid}/${label}` };
}

export async function serviceState(target: string, tools: MacServiceRuntime) {
  try {
    const output = await tools.capture("/bin/launchctl", ["print", target]);
    return /^\s*state = running\s*$/m.test(output) && /^\s*pid = [1-9][0-9]*\s*$/m.test(output)
      ? "running"
      : "loaded";
  } catch (error) {
    const code = (error as { code?: number }).code;
    if (code === 113 || code === 3) return "missing";
    throw new Error(
      "Could not inspect the Mac runner service. Sign in to the macOS desktop and retry.",
    );
  }
}
