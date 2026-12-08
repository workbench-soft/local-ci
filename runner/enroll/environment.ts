import { chmod, copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Machine, Registration } from "./types.ts";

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
  const inherited = [
    "ANDROID_HOME",
    "ANDROID_SDK_ROOT",
    "JAVA_HOME",
    "MISE_DATA_DIR",
    "MISE_GLOBAL_CONFIG_FILE",
    "MISE_CACHE_DIR",
    "MISE_STATE_DIR",
  ];
  const variables: Record<string, string> = {
    LANG: "en_US.UTF-8",
    PATH: input.PATH ?? "",
    RUNNER_TOOL_CACHE: join(machine.root, "_tool"),
    AGENT_TOOLSDIRECTORY: join(machine.root, "_tool"),
    pnpm_config_store_dir: join(machine.root, "_pnpm-store"),
    pnpm_config_package_import_method: "copy",
    pnpm_config_confirm_modules_purge: "false",
    "ORG_GRADLE_PROJECT_android.builder.sdkDownload": "false",
  };
  for (const name of inherited) if (input[name]) variables[name] = input[name]!;
  if (!input.PATH || (machine.tier === 'full' && (!variables.MISE_DATA_DIR || !variables.ANDROID_HOME))) {
    throw new Error('The selected CI toolchain is missing. Start with setup-runner.sh or setup-runner.ps1.');
  }
  await mkdir(machine.work, { recursive: true });
  await mkdir(variables.RUNNER_TOOL_CACHE, { recursive: true });
  await mkdir(variables.pnpm_config_store_dir, { recursive: true });
  if (machine.platform === "win" && machine.tier === 'full') {
    const hook = join(machine.root, "clean-work-windows.sh");
    await copyFile(join(machine.source, "runner", "clean-work.ps1"), join(machine.root, "clean-work.ps1"));
    await copyFile(join(machine.source, "runner", "clean-work-windows.sh"), hook);
    variables.ACTIONS_RUNNER_HOOK_JOB_STARTED = hook;
  }
  if ([...Object.values(variables), input.PATH].some((value) => /[\r\n\0]/.test(value))) {
    throw new Error("A tool path contains an unsupported newline or NUL character.");
  }
  await writeFile(
    join(machine.root, ".env"),
    Object.entries(variables)
      .map(([key, value]) => `${key}=${value}`)
      .join("\n") + "\n",
    { mode: 0o600 },
  );
  await writeFile(join(machine.root, ".path"), input.PATH, { mode: 0o600 });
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
