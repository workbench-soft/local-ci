// Checks a vendored Workbench Soft design snapshot against its manifest.
// Copied into consumer repos as design/vendor/wbs/verify.mjs by design/sync.mjs. Do not edit there.
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expoNewer } from "./snapshot-expo.mjs";
import { stackFiles } from "./snapshot-stacks.mjs";

const commonFiles = [
  "DESIGN.md",
  "architecture.md",
  "catalog.json",
  "catalog.md",
  "design.dsds.json",
  "guide-tokens.md",
  "guide.md",
  "raw-values.mjs",
  "snapshot-expo.mjs",
  "snapshot-stacks.mjs",
  "token-catalog.json",
  "token-catalog.md",
  "tokens.dtcg.json",
  "tokens.dsds.json",
  "verify.mjs",
];
export const hashText = (text) =>
  createHash("sha256").update(text.replace(/\r\n/g, "\n")).digest("hex");

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isRegularFile = (path) => existsSync(path) && lstatSync(path).isFile();

export function requiredFiles(stacks) {
  if (
    !Array.isArray(stacks) ||
    !stacks.length ||
    new Set(stacks).size !== stacks.length ||
    stacks.some((stack) => typeof stack !== "string" || !Object.hasOwn(stackFiles, stack))
  ) {
    return null;
  }
  return new Set([...commonFiles, ...stacks.flatMap((stack) => stackFiles[stack])]);
}

/** `allowOlder` accepts a snapshot from before a control was added. A codemod reads those too. */
export function verifySnapshot(directory, { allowOlder = false } = {}) {
  const problems = [];
  const manifestPath = join(directory, "manifest.json");
  if (!isRegularFile(manifestPath)) return [`missing or non-regular ${manifestPath}`];
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch {
    return ["manifest.json is not valid JSON"];
  }
  if (!isRecord(manifest) || !isRecord(manifest.files)) {
    return ["manifest.json has an invalid files map"];
  }
  const { sourceRevision, stacks, files } = manifest;
  if (typeof sourceRevision !== "string" || !/^[a-f0-9]{40}$/.test(sourceRevision)) {
    problems.push("manifest.json has no exact sourceRevision");
  }
  const required = requiredFiles(stacks);
  if (!required) return [...problems, "manifest.json has invalid stacks"];
  for (const name of Object.keys(files)) {
    if (!required.has(name)) problems.push(`manifest.json has unexpected file ${name}`);
  }
  for (const name of required) {
    const path = join(directory, name);
    if (!Object.hasOwn(files, name)) {
      if (allowOlder && expoNewer.includes(name) && !existsSync(path)) continue;
      problems.push(`manifest.json missing ${name}`);
      continue;
    }
    const expected = files[name];
    if (typeof expected !== "string" || !/^[a-f0-9]{64}$/.test(expected)) {
      problems.push(`manifest.json has invalid hash for ${name}`);
    } else if (!isRegularFile(path)) {
      problems.push(`missing or non-regular ${name}`);
    } else if (hashText(readFileSync(path, "utf8")) !== expected) {
      problems.push(`${name} differs from the synced copy; rerun design-sync`);
    }
  }
  for (const name of readdirSync(directory)) {
    if (name !== "manifest.json" && !required.has(name)) problems.push(`unexpected ${name}`);
  }
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const directory = process.argv[2] ?? fileURLToPath(new URL(".", import.meta.url));
  const problems = verifySnapshot(directory);
  for (const problem of problems) console.error(`design snapshot: ${problem}`);
  if (problems.length) process.exit(1);
  console.log("design snapshot: ok");
}
