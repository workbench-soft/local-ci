import { posix } from 'node:path';
import { repairablePath } from './self-heal-policy.ts';

export type Source = { path: string; text: string };

const sensitive =
  /(?:^|\/)(?:auth|security|credentials|secrets?|billing|payments?|store|deploy|release|ci|permissions?)(?:[./_-]|$)/i;
const testPath = /(?:^|\/)(?:tests?|__tests__)(?:\/|$)|(?:\.|_)(?:test|spec)\.[cm]?[jt]sx?$/i;

export function isTestPath(path: string): boolean {
  return testPath.test(path);
}

export function aiPath(path: string): boolean {
  return repairablePath(path, true) && !sensitive.test(path) && !isTestPath(path);
}

export function mentionsPath(log: string, path: string): boolean {
  const text = log.replaceAll('\\', '/');
  return [`/${path}:`, `${path}:`, `${path}(`, `"${path}"`, `/${path}"`].some((part) => text.includes(part));
}

function cleanDiagnostic(line: string): string {
  return line
    .replace(new RegExp(String.fromCharCode(27) + '\\[[0-9;]*m', 'g'), '')
    .replace(/\b(?:Bearer|Basic)\s+\S+/gi, '[redacted]')
    .replace(/\b(?:gh[pousr]_|github_pat_|sk-)[\w-]+/g, '[redacted]')
    .replace(/\b(?:token|password|secret|api[_-]?key)\s*[:=]\s*\S+/gi, '[redacted]')
    .replace(/https?:\/\/[^/\s]+@/gi, 'https://[redacted]@')
    .replace(/[A-Za-z0-9+/=_-]{48,}/g, '[redacted]')
    .slice(0, 500);
}

function cleanTestSource(text: string): string {
  return text
    .replace(/\b(?:Bearer|Basic)\s+\S+/gi, '[redacted]')
    .replace(/\b(?:gh[pousr]_|github_pat_|sk-)[\w-]+/g, '[redacted]')
    .replace(/\b(?:token|password|secret|api[_-]?key)\s*[:=]\s*\S+/gi, '[redacted]')
    .replace(/https?:\/\/[^/\s]+@/gi, 'https://[redacted]@')
    .replace(/[A-Za-z0-9+/=_-]{48,}/g, '[redacted]')
    .slice(0, 12_000);
}

function importedPaths(file: Source, tracked: string[]): string[] {
  const candidates = new Set(tracked.filter(aiPath));
  const found = new Set<string>();
  const imports = /(?:from\s*|import\s*\(|require\s*\()\s*['"]((?:\.\.\/|\.\/)[^'"]+)['"]/g;
  for (const [, specifier] of file.text.matchAll(imports)) {
    const base = posix.normalize(posix.join(posix.dirname(file.path), specifier));
    const tsBase = base.replace(/\.(?:mjs|cjs|js)$/i, '');
    const choices = [
      base,
      `${base}.ts`,
      `${base}.tsx`,
      `${base}.js`,
      `${tsBase}.ts`,
      `${tsBase}.tsx`,
      `${base}/index.ts`,
      `${base}/index.tsx`,
    ];
    const match = choices.find((path) => candidates.has(path));
    if (match) found.add(match);
  }
  return [...found];
}

/** Read-only tests reveal intended behavior; only application sources can be edited. */
export function aiContext(
  log: string,
  tracked: string[],
  testFiles: Source[] = [],
): { paths: string[]; diagnostics: string[]; tests: Source[] } {
  const paths = new Set<string>();
  const diagnostics: string[] = [];
  const tests = new Map<string, Source>();
  const candidates = tracked.filter(aiPath);
  const readOnlyTests = testFiles.filter((file) => isTestPath(file.path));
  for (const raw of log.split('\n')) {
    if (diagnostics.length >= 16) break;
    const line = raw.replaceAll('\\', '/');
    const direct = candidates.filter((path) => mentionsPath(line, path));
    const matchingTests = readOnlyTests.filter((file) => mentionsPath(line, file.path));
    if (!direct.length && !matchingTests.length) continue;
    for (const path of direct) if (paths.size < 3) paths.add(path);
    for (const file of matchingTests) {
      if (tests.size < 2) tests.set(file.path, { path: file.path, text: cleanTestSource(file.text) });
      for (const path of importedPaths(file, tracked)) if (paths.size < 3) paths.add(path);
    }
    diagnostics.push(cleanDiagnostic(line));
  }
  return { paths: [...paths], diagnostics, tests: [...tests.values()] };
}
