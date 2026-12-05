import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

export const root = resolve(import.meta.dirname, "../..");
export function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), "wbs-mac-test-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const bin = join(directory, "bin");
  const temporary = join(directory, "temporary");
  mkdirSync(bin);
  mkdirSync(temporary);
  const env = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH}`,
    TMPDIR: temporary,
    WBS_TEST_LOG: join(directory, "commands"),
    WBS_BOOTSTRAP_ARCH: "arm64",
    ANDROID_HOME: join(directory, "sdk"),
  };
  function executable(path, body) {
    mkdirSync(resolve(path, ".."), { recursive: true });
    writeFileSync(path, `#!/bin/bash\nset -eu\n${body}\n`, { mode: 0o700 });
  }
  function command(name, body) {
    executable(join(bin, name), body);
  }
  function run(script, extra = {}) {
    return spawnSync("/bin/bash", ["-c", script], { env: { ...env, ...extra }, encoding: "utf8" });
  }
  return { directory, bin, env, command, executable, run };
}
