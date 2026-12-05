import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

export async function acquireLock(path: string): Promise<() => Promise<void>> {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  try {
    await writeFile(path, String(process.pid), { flag: "wx", mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    const recovery = `${path}.recovery`;
    try {
      await mkdir(recovery);
    } catch {
      throw new Error(
        "Another setup is holding the recovery lock. Close other setup windows before retrying.",
      );
    }
    try {
      const pid = Number(await readFile(path, "utf8"));
      if (!Number.isSafeInteger(pid) || pid < 1) {
        throw new Error(
          `An incomplete setup lock remains at ${path}. Close other setup windows before removing it.`,
        );
      }
      let stale = false;
      try {
        process.kill(pid, 0);
      } catch (check) {
        stale = (check as NodeJS.ErrnoException).code === "ESRCH";
      }
      if (!stale)
        throw new Error("Another runner setup is already running. Let that terminal finish first.");
      await rm(path);
      // A new installer can race this write, but wx grants only one ownership.
      await writeFile(path, String(process.pid), { flag: "wx", mode: 0o600 });
    } finally {
      await rm(recovery, { recursive: true, force: true });
    }
  }
  return async () => {
    await rm(path, { force: true });
  };
}
