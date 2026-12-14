import { chmod, copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Machine, Registration } from "./types.ts";
import { planEnvironment } from "./environment-plan.ts";

export async function readRegistration(root: string): Promise<Registration | null> {
  let raw: string;
  try {
    raw = await readFile(join(root, ".runner"), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
  let record: Registration;
  try {
    record = JSON.parse(raw);
  } catch {
    throw new Error(
      "The existing runner registration is unreadable. Its files were left in place.",
    );
  }
  if (
    !Number.isSafeInteger(record.agentId) ||
    record.agentId < 1 ||
    typeof record.agentName !== "string" ||
    record.gitHubUrl?.replace(/\/$/, "").toLowerCase() !== "https://github.com/workbench-soft"
  ) {
    throw new Error(
      "The existing folder does not contain a valid Workbench organization runner. Its files were left in place.",
    );
  }
  try {
    await readFile(join(root, ".credentials"), "utf8");
  } catch {
    throw new Error(
      "The runner registration is incomplete: .credentials is missing. Ask an owner to remove this stale runner before reinstalling.",
    );
  }
  return record;
}

export async function writeEnvironment(machine: Machine, input = process.env): Promise<void> {
  const { variables, path, hook } = planEnvironment(machine, input);
  await mkdir(machine.work, { recursive: true });
  await mkdir(variables.RUNNER_TOOL_CACHE, { recursive: true });
  await mkdir(variables.pnpm_config_store_dir, { recursive: true });
  if (hook) {
    await copyFile(join(machine.source, "runner", "clean-work.ps1"), join(machine.root, "clean-work.ps1"));
    await copyFile(join(machine.source, "runner", "clean-work-windows.sh"), hook);
  }
  await writeFile(
    join(machine.root, ".env"),
    Object.entries(variables)
      .map(([key, value]) => `${key}=${value}`)
      .join("\n") + "\n",
    { mode: 0o600 },
  );
  await writeFile(join(machine.root, ".path"), path, { mode: 0o600 });
}

export async function protectCredentials(machine: Machine): Promise<void> {
  if (machine.platform !== "osx") return;
  for (const name of [".runner", ".credentials", ".credentials_rsaparams", ".env", ".path"]) {
    try {
      await chmod(join(machine.root, name), 0o600);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
}
