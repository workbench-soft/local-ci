import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { command, cleanEnvironment } from "./command.ts";
import { verifiedDownload } from "./download.ts";
import { latestAsset } from "./release.ts";
import { windowsService } from "./service.ts";
import type { Enrollment, Machine } from "./types.ts";

export async function installArchive(machine: Machine): Promise<void> {
  await mkdir(machine.root, { recursive: true, mode: 0o700 });
  if (machine.platform === "win") await windowsService(machine, "Protect");
  const asset = await latestAsset(machine.platform, machine.arch);
  const temporary = await mkdtemp(join(tmpdir(), "wbs-runner-"));
  try {
    console.log(
      `\nDownloading and checking GitHub Actions runner ${asset.version} (${machine.arch})…`,
    );
    const archive = join(temporary, asset.name);
    await verifiedDownload(asset, archive);
    if (machine.platform === "osx")
      await command("/usr/bin/tar", ["-xzf", archive, "-C", machine.root]);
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
        machine.root,
      ]);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

// Keep GitHub-owned platform labels so Full promotion only updates custom capabilities.
export function configuration(machine: Machine, enrollment: Enrollment) {
  return {
    program: join(
      machine.root,
      "bin",
      `Runner.Listener${machine.platform === "win" ? ".exe" : ""}`,
    ),
    args: [
      "configure",
      "--unattended",
      "--url",
      "https://github.com/workbench-soft",
      "--name",
      enrollment.runnerName,
      "--runnergroup",
      enrollment.runnerGroup,
      "--labels",
      machine.tier === 'lite' ? 'lite' : machine.platform === "win" ? "local,heavy,android" : "local,android",
      "--work",
      machine.work,
    ],
    options: {
      cwd: machine.root,
      env: { ...cleanEnvironment(), ACTIONS_RUNNER_INPUT_TOKEN: enrollment.token },
    },
  };
}

export async function configure(machine: Machine, enrollment: Enrollment): Promise<void> {
  const { program, args, options } = configuration(machine, enrollment);
  try {
    await command(program, args, options);
  } finally {
    delete (options.env as NodeJS.ProcessEnv).ACTIONS_RUNNER_INPUT_TOKEN;
    enrollment.token = "";
  }
}
