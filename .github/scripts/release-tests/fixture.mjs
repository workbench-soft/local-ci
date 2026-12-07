import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";

const read = (file) => (existsSync(file) ? readFileSync(file, "utf8") : "");
const unix = (file) => file.replaceAll("\\", "/");
export const templates = resolve(import.meta.dirname, "..");
export const job = (name, conclusion = "success", status = "completed") => ({
  name,
  conclusion,
  status,
});

export function fixture(t, options = {}) {
  const root = mkdtempSync(join(tmpdir(), "release-gate-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, body] of [
    ["gh", readFileSync(new URL("./gh.sh", import.meta.url), "utf8")],
    ["sleep", '#!/bin/sh\necho sleep >> "$TEST_CALLS"\n'],
  ]) {
    writeFileSync(join(root, name), body);
    chmodSync(join(root, name), 0o755);
  }
  writeFileSync(
    join(root, "jobs"),
    JSON.stringify(options.pages ?? [{ jobs: options.jobs ?? [] }]),
  );
  if (options.runs)
    writeFileSync(join(root, "runs"), JSON.stringify({ workflow_runs: options.runs }));
  writeFileSync(
    join(root, "release"),
    JSON.stringify(options.release ?? { draft: false, assets: [] }),
  );
  const path = `${root}${delimiter}${process.env.PATH ?? process.env.Path ?? ""}`;
  const env = {
    ...process.env,
    PATH: path,
    Path: path,
    GITHUB_REPOSITORY: "test/repo",
    GITHUB_OUTPUT: unix(join(root, "output")),
    GITHUB_EVENT_NAME: options.event ?? "workflow_run",
    GITHUB_RUN_ID: "15",
    GH_TOKEN: "fixture-only",
    SHA: options.sha ?? "a".repeat(40),
    CHECKS_WORKFLOW: options.workflow ?? "checks.yml",
    RELEASE_WORKFLOW: "release.yml",
    RUNNER_TEMP: unix(root),
    TEST_ROOT: unix(root),
    TEST_CALLS: unix(join(root, "calls")),
    TEST_QUERIES: unix(join(root, "queries")),
    TEST_CHECKS: options.checks ?? "failure",
    TEST_NEXT: options.next ?? options.checks ?? "failure",
    TEST_API_FAIL: options.apiFail ?? "",
    TEST_EMPTY: options.empty ? "1" : "0",
    TEST_MODE: options.mode ?? "cancel",
    TEST_RELEASE_FAIL: options.releaseFail ?? "",
    TEST_AFTER_PUBLISH: options.afterPublish ?? options.next ?? options.checks ?? "failure",
  };
  return {
    root,
    env,
    run(command, args, cwd = root) {
      // Windows Git and shell startup can exceed ten seconds during retry tests.
      const result = spawnSync(command, args, { cwd, env, encoding: "utf8", timeout: 60_000 });
      if (result.error) {
        throw new Error(`Fixture command failed: ${command}`, { cause: result.error });
      }
      return {
        ...result,
        trace: read(join(root, "calls")).trim().split("\n").filter(Boolean),
        output: read(join(root, "output")),
        queries: read(join(root, "queries")),
      };
    },
  };
}

export function runGate(t, options = {}) {
  return fixture(t, options).run("sh", [
    join(templates, "release-gate.sh"),
    options.mode ?? "cancel",
  ]);
}

export function stepBody(path, name) {
  const text = readFileSync(path, "utf8").split(`      - name: ${name}\n`)[1];
  if (!text) throw new Error(`Missing workflow step: ${name}`);
  return text
    .split("        run: |\n")[1]
    .split(/^(?! {10}|\s*$)/m)[0]
    .replace(/^ {10}/gm, "");
}
