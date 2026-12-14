import { join } from "node:path";
import type { Machine } from "./types.ts";

/** Build the complete allowlisted environment before touching the filesystem. */
export function planEnvironment(machine: Machine, input: NodeJS.ProcessEnv) {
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
  if (!input.PATH || (machine.tier === "full" && (!variables.MISE_DATA_DIR || !variables.ANDROID_HOME))) {
    throw new Error("The selected CI toolchain is missing. Start with setup-runner.sh or setup-runner.ps1.");
  }
  const hook = machine.platform === "win" && machine.tier === "full"
    ? join(machine.root, "clean-work-windows.sh")
    : undefined;
  if (hook) variables.ACTIONS_RUNNER_HOOK_JOB_STARTED = hook;
  if ([...Object.values(variables), input.PATH].some((value) => /[\r\n\0]/.test(value))) {
    throw new Error("A tool path contains an unsupported newline or NUL character.");
  }
  return { variables, path: input.PATH, hook };
}
