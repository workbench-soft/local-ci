import { chmod, copyFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cleanEnvironment } from "./command.ts";
import { descriptor, exists, runtime, serviceState } from "./mac-service-state.ts";
import type { Machine } from "./types.ts";
export type { MacServiceRuntime } from "./mac-service-state.ts";

export async function startMacService(machine: Machine, tools = runtime()): Promise<void> {
  const service = await descriptor(machine, tools);
  if (!(await exists(service.plist))) {
    await tools.run("/bin/bash", [join(machine.root, "svc.sh"), "install"], {
      cwd: machine.root,
      env: { ...cleanEnvironment(), GITHUB_ACTIONS_RUNNER_SERVICE_TEMPLATE: "" },
    });
  }
  const plist = JSON.parse(
    await tools.capture("/usr/bin/plutil", ["-convert", "json", "-o", "-", service.plist]),
  );
  if (
    !plist ||
    typeof plist !== "object" ||
    plist.Label !== service.label ||
    plist.WorkingDirectory !== machine.root ||
    !Array.isArray(plist.ProgramArguments) ||
    plist.ProgramArguments.length !== 1 ||
    plist.ProgramArguments[0] !== join(machine.root, "runsvc.sh")
  ) {
    throw new Error(
      "The existing LaunchAgent does not belong to this runner. It was left unchanged.",
    );
  }
  // Repair an installation interrupted after plist creation, without replacing live registration.
  if (!(await exists(join(machine.root, "runsvc.sh")))) {
    await copyFile(join(machine.root, "bin", "runsvc.sh"), join(machine.root, "runsvc.sh"));
    await chmod(join(machine.root, "runsvc.sh"), 0o700);
  }
  if (!(await exists(service.marker)))
    await writeFile(service.marker, `${service.plist}\n`, { mode: 0o600 });
  const state = await serviceState(service.target, tools);
  if (state === "missing")
    await tools.run("/bin/launchctl", ["bootstrap", service.domain, service.plist]);
  else if (state !== "running") await tools.run("/bin/launchctl", ["kickstart", service.target]);
}

export async function restartMacService(machine: Machine, tools = runtime()): Promise<void> {
  const service = await descriptor(machine, tools);
  if (await serviceState(service.target, tools) === 'missing')
    throw new Error('The Mac runner service is missing; rerun setup.');
  await tools.run('/bin/launchctl', ['kickstart', '-k', service.target]);
  await confirmMacService(machine, tools);
}

export async function confirmMacService(machine: Machine, tools = runtime()): Promise<void> {
  const service = await descriptor(machine, tools);
  for (let attempt = 0; attempt < 30; attempt++) {
    if ((await serviceState(service.target, tools)) === "running") return;
    await tools.sleep(2000);
  }
  throw new Error(
    `The Mac runner service did not start. Check ${join(machine.root, "_diag")} and rerun setup.`,
  );
}
