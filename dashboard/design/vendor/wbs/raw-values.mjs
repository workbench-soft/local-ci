// Ratchet on raw colors in UI code: node design/vendor/wbs/raw-values.mjs [--update]
// Copied into consumer repos by design/sync.mjs. Reads design/raw-values.json in the repo:
// { "roots": ["src"], "baseline": { "src/old.css": 3 }, "domain": { "src/chart.ts": "why" } }.
import { lstatSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const skip = /(^|\/)(node_modules|build|dist|vendor|\.git)(\/|$)|\.test\.|\.spec\./;
const cssHex = /(?<![\w-])#(?:[0-9a-fA-F]{3}){1,2}\b|\brgba?\(|\bhsla?\(/g;
const patterns = {
  ".css": cssHex,
  ".ts": /["'`]#(?:[0-9a-fA-F]{3}){1,2}["'`]|\brgba?\(/g,
  ".tsx": /["'`]#(?:[0-9a-fA-F]{3}){1,2}["'`]|\brgba?\(/g,
  ".kt": /\b0x[0-9A-Fa-f]{8}\b|Color\.parseColor\(|Color\.rgb\(/g,
};

export function countRaw(text, extension) {
  const pattern = patterns[extension];
  if (!pattern) return 0;
  const lines = text.split("\n").filter((line) => extension !== ".css" || line.includes(":"));
  return lines.reduce((sum, line) => sum + (line.match(pattern)?.length ?? 0), 0);
}

function sourceRoot(root, folder) {
  if (typeof folder !== "string" || !folder.trim() || isAbsolute(folder)) {
    throw new Error("raw colors: roots need nonempty relative directory paths");
  }
  const directory = resolve(root, folder);
  const key = relative(root, directory);
  const outside = key === ".." || key.startsWith(`..${sep}`) || isAbsolute(key);
  if (outside || skip.test(key.replaceAll("\\", "/"))) {
    throw new Error(`raw colors: invalid source root ${folder}`);
  }
  let path = root;
  for (const part of key.split(sep).filter(Boolean)) {
    path = join(path, part);
    if (!lstatSync(path, { throwIfNoEntry: false })?.isDirectory()) {
      throw new Error(`raw colors: missing or non-directory source root ${folder}`);
    }
  }
  return directory;
}
function walk(root, directory, found) {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    const key = relative(root, path).replaceAll("\\", "/");
    if (skip.test(key)) continue;
    const entry = lstatSync(path);
    if (entry.isSymbolicLink()) throw new Error(`raw colors: symbolic link ${key}`);
    if (entry.isDirectory()) walk(root, path, found);
    else if (patterns[extname(name)]) {
      if (!entry.isFile()) throw new Error(`raw colors: non-regular source file ${key}`);
      const count = countRaw(readFileSync(path, "utf8"), extname(name));
      if (count) found[key] = count;
    }
  }
}
export function checkRaw(root, config) {
  const found = {};
  if (!Array.isArray(config.roots) || !config.roots.length) {
    throw new Error("raw colors: at least one source root is required");
  }
  for (const folder of config.roots) walk(root, sourceRoot(root, folder), found);
  for (const [path, reason] of Object.entries(config.domain ?? {})) {
    if (typeof reason !== "string" || reason.trim().length < 10) {
      throw new Error(`domain ${path} needs a reason`);
    }
    delete found[path];
  }
  const baseline = config.baseline ?? {};
  const valid = (n) => Number.isSafeInteger(n) && n >= 0;
  const validBaseline = !Array.isArray(baseline) && typeof baseline === "object";
  if (!validBaseline || !Object.values(baseline).every(valid)) {
    throw new Error("raw colors: baseline must map paths to nonnegative integer counts");
  }
  const grown = Object.entries(found)
    .filter(([path, count]) => count > (baseline[path] ?? 0))
    .map(([path, count]) => `${path}: ${count} raw colors, baseline ${baseline[path] ?? 0}`);
  const shrunk = Object.fromEntries(
    Object.entries(baseline)
      .map(([path, count]) => [path, Math.min(count, found[path] ?? 0)])
      .filter(([, count]) => count > 0),
  );
  return { found, grown, shrunk };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = process.cwd();
  const configPath = join(root, "design", "raw-values.json");
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  const { grown, shrunk } = checkRaw(root, config);
  if (process.argv.includes("--update")) {
    if (grown.length) console.error("raw colors: --update only lowers the baseline");
    writeFileSync(configPath, JSON.stringify({ ...config, baseline: shrunk }, null, 2) + "\n");
  }
  for (const line of grown) console.error(`raw colors: ${line}; use a --wbs-color-* role`);
  if (grown.length) process.exit(1);
  console.log("raw colors: no new raw colors");
}
