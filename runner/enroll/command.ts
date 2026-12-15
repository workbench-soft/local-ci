import { spawn } from "node:child_process";
import { basename } from "node:path";

export function cleanEnvironment(input = process.env): NodeJS.ProcessEnv {
  return Object.fromEntries(
    Object.entries(input).filter(
      ([key]) =>
        !/^(GH_TOKEN|GITHUB_TOKEN|GITHUB_PAT|ACTIONS_RUNNER_INPUT_.*|WBS_ENROLLMENT_.*)$/i.test(
          key,
        ),
    ),
  );
}

export function command(
  program: string,
  args: string[],
  options: {
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    timeout?: number;
    quiet?: boolean;
  } = {},
): Promise<void> {
  return new Promise((resolve, reject) => {
    const failure = (code: number | null) =>
      new Error(
        `${basename(program)} failed (exit ${code ?? "interrupted"}). Setup can be run again.`,
      );
    const child = spawn(program, args, {
      cwd: options.cwd,
      env: options.env ?? cleanEnvironment(),
      shell: false,
      stdio: options.quiet ? "ignore" : "inherit",
      windowsHide: true,
      signal: AbortSignal.timeout(options.timeout ?? 600_000),
    });
    child.once("error", (error) =>
      reject(
        error.name === "AbortError"
          ? failure(null)
          : new Error(`Could not run ${basename(program)}. Check that the required tool is installed.`),
      ),
    );
    child.once("exit", (code) =>
      code === 0 ? resolve() : reject(failure(code)),
    );
  });
}

export async function openBrowser(url: string, platform: string): Promise<void> {
  if (!url.startsWith("https://runners.workbench-soft.com/"))
    throw new Error("Unexpected sign-in address.");
  try {
    if (platform === "osx") await command("/usr/bin/open", [url], { quiet: true });
    else await command("rundll32.exe", ["url.dll,FileProtocolHandler", url], { quiet: true });
  } catch {
    console.log(`Open this address in your browser to continue:\n${url}`);
  }
}
