import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { MacServiceRuntime } from "./mac-service.ts";
import type { Machine } from "./types.ts";

export async function serviceFixture(installed = true) {
  const directory = await mkdtemp(join(tmpdir(), "runner-mac-service-"));
  const home = join(directory, "home with spaces");
  const root = join(directory, "runner");
  const label = "actions.runner.workbench-soft.mac-member";
  const plistPath = join(home, "Library", "LaunchAgents", `${label}.plist`);
  const plist = {
    Label: label,
    WorkingDirectory: root,
    ProgramArguments: [join(root, "runsvc.sh")],
  };
  const commands: string[][] = [];
  let state = installed ? "running" : "missing";
  const machine: Machine = {
    root,
    work: join(root, "_work"),
    source: directory,
    machineName: "mac",
    platform: "osx",
    arch: "arm64",
    tier: "full",
  };
  await mkdir(join(root, "bin"), { recursive: true });
  await mkdir(join(home, "Library", "LaunchAgents"), { recursive: true });
  await writeFile(join(root, "svc.sh"), `#!/bin/bash\nSVC_NAME="${label}"\n`);
  await writeFile(join(root, "bin", "runsvc.sh"), "#!/bin/bash\nexit 0\n");
  const install = async () => {
    await writeFile(plistPath, "fixture plist");
    await writeFile(join(root, ".service"), `${plistPath}\n`);
    await writeFile(join(root, "runsvc.sh"), "#!/bin/bash\nexit 0\n");
  };
  if (installed) await install();
  const tools: MacServiceRuntime = {
    home,
    uid: 501,
    sleep: async () => {},
    capture: async (program) => {
      if (program.endsWith("plutil")) return JSON.stringify(plist);
      if (state === "missing") throw Object.assign(new Error("Not loaded"), { code: 113 });
      return state === "running" ? "state = running\n pid = 812\n" : "state = waiting\n";
    },
    run: async (program, args) => {
      commands.push([program, ...args]);
      if (program === "/bin/bash") await install();
      else state = "running";
    },
  };
  return {
    directory,
    machine,
    tools,
    plist,
    plistPath,
    commands,
    setState: (value: string) => {
      state = value;
    },
  };
}
