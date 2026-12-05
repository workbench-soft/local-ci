import assert from "node:assert/strict";
import { lstatSync, mkdirSync, readFileSync, readlinkSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fixture, root } from "./macos-fixture.mjs";

const script = join(root, "runner/setup/macos-android.sh").replaceAll("'", "'\\''");
for (const existing of ["missing", "directory", "symlink"]) {
  test(`Android latest alias preserves an existing ${existing}`, (t) => {
    const f = fixture(t);
    const latest = join(f.env.ANDROID_HOME, "cmdline-tools/latest");
    f.executable(
      join(f.env.ANDROID_HOME, "cmdline-tools/workbench-15859902/bin/sdkmanager"),
      '[ "$2" = --install ] || exit 0; shift 2; for p in "$@"; do d="$ANDROID_HOME/${p//;/\\/}"; mkdir -p "$d"; touch "$d/package.xml"; done',
    );
    if (existing === "directory") {
      mkdirSync(latest);
      f.executable(join(latest, "bin/sdkmanager"), "echo personal-sdk-tools");
    } else if (existing === "symlink") symlinkSync("personal-sdk-tools", latest);
    const result = f.run(`set -euo pipefail; source '${script}'; wbs_install_android`);
    assert.equal(result.status, 0, result.stderr);
    if (existing === "directory") {
      assert.equal(lstatSync(latest).isDirectory(), true);
      assert.match(readFileSync(join(latest, "bin/sdkmanager"), "utf8"), /personal-sdk-tools/);
    } else {
      assert.equal(
        readlinkSync(latest),
        existing === "missing" ? "workbench-15859902" : "personal-sdk-tools",
      );
    }
  });
}
