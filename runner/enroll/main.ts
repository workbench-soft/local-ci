import { machineFor, installPlan } from "./machine.ts";
import { acquireLock } from "./lock.ts";
import { requireReady } from "./http.ts";
import { readRegistration, writeEnvironment, protectCredentials } from "./environment.ts";
import { installArchive, configure } from "./install.ts";
import { startService, confirmLocalListener } from "./service.ts";
import { enroll, confirmOnline } from "./session.ts";
import { saveLiteProof, upgradeLite } from './promotion.ts';

export async function main(args = process.argv.slice(2)): Promise<void> {
  if (args.includes("--help")) {
    console.log(
      "Workbench Soft CI runner\nRun setup-runner.sh (Mac) or setup-runner.ps1 (Windows).\n--plan shows configuration without changing this computer.",
    );
    return;
  }
  if (args.some((value) => value !== "--plan"))
    throw new Error("Unknown argument. Use --help for usage.");
  if (process.platform === "darwin" && process.getuid?.() === 0) {
    throw new Error("Run setup as your normal macOS user, without sudo.");
  }
  const machine = machineFor();
  console.log(`\nWorkbench Soft · CI runner\n${installPlan(machine).join("\n")}`);
  if (args.includes("--plan")) return;
  const unlock = await acquireLock(`${machine.root}.setup-lock`);
  try {
    const existing = await readRegistration(machine.root);
    if (existing) {
      console.log(
        `\n${existing.agentName} is already registered. Keeping its registration and current jobs.`,
      );
      const now = Date.now();
      await startService(machine);
      await confirmLocalListener(machine, now);
      await upgradeLite(machine, existing);
      console.log(`\nRunner service is running. Registration: ${existing.agentName}.`);
      return;
    }
    await requireReady();
    await installArchive(machine);
    await writeEnvironment(machine);
    const enrollment = await enroll(machine);
    console.log(`\nSigned in as ${enrollment.login}. Registering ${enrollment.runnerName}…`);
    try {
      await configure(machine, enrollment);
    } finally {
      enrollment.token = "";
      await protectCredentials(machine);
    }
    const registered = await readRegistration(machine.root);
    if (!registered)
      throw new Error("GitHub did not save the runner registration. Run setup again.");
    await startService(machine);
    console.log("\nWaiting for GitHub to confirm the runner is online…");
    await confirmOnline(enrollment, registered);
    await saveLiteProof(machine, enrollment, registered);
    enrollment.secret = "";
    console.log(
      `\nReady. ${registered.agentName} is online for workbench-soft.\nYou can close this terminal. ${machine.platform === "osx" ? "Stay signed in to macOS." : "The runner starts again at boot."}\nRunner and diagnostic logs: ${machine.root}\nKeep this computer awake and connected while jobs run.`,
    );
  } finally {
    await unlock();
  }
}
