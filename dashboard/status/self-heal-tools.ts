/** Resolve formatter inputs from the checked-out repository, never from failing job commands. */
export function safeRelativePath(path: string): boolean {
  return (
    /^[\w./-]+$/.test(path) &&
    path.split('/').every((part) => part !== '' && part !== '.' && part !== '..' && !part.startsWith('-'))
  );
}

/** Only shell sources, including the release scripts and hooks that CI actually checks. */
export function shellRepairPath(path: string): boolean {
  if (!safeRelativePath(path)) return false;
  if (path === '.husky/pre-push' || path === '.githooks/pre-push') return true;
  if (/^\.github\/scripts\/[\w/-]+\.sh$/.test(path) || /^\.githooks\/[\w/-]+\.sh$/.test(path)) return true;
  return path.endsWith('.sh') && path.split('/').every((part) => !part.startsWith('.'));
}

export type ShellFormat = { flags: string[]; files: string[] };

/** Recognize only literal shfmt diff commands with supported formatting flags.
 * Expand directories against tracked paths, not the filesystem or a shell.
 */
export function shellFormats(config: string, tracked: string[]): ShellFormat[] {
  const result: ShellFormat[] = [];
  for (const match of config.matchAll(/["']shfmt ([^"'\r\n]+)["']/g)) {
    const tokens = match[1].trim().split(/\s+/);
    if (tokens.filter((token) => token === '-d').length !== 1 || tokens.includes('-w')) continue;
    const flags: string[] = [];
    const paths: string[] = [];
    let readingPaths = false;
    let valid = true;
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (!readingPaths && token === '-d') continue;
      if (!readingPaths && token === '-i' && /^[0-8]$/.test(tokens[i + 1] ?? '')) {
        flags.push(token, tokens[++i]);
      } else if (!readingPaths && ['-ci', '-bn', '-sr', '-kp', '-fn'].includes(token)) {
        flags.push(token);
      } else if (safeRelativePath(token)) {
        readingPaths = true;
        paths.push(token);
      } else {
        valid = false;
        break;
      }
    }
    if (!valid || !paths.length) continue;
    const files = tracked.filter(
      (file) => shellRepairPath(file) && paths.some((path) => file === path || file.startsWith(path + '/')),
    );
    if (files.length) result.push({ flags, files: [...new Set(files)].sort() });
  }
  return result;
}

/** Root workspace first; otherwise use outermost tracked Cargo manifests. */
export function rustManifests(tracked: string[]): string[] {
  const manifests = tracked
    .filter(
      (path) =>
        safeRelativePath(path) &&
        /(?:^|\/)Cargo\.toml$/.test(path) &&
        !path.split('/').some((part) => part.startsWith('.')),
    )
    .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
  const roots: string[] = [];
  for (const manifest of manifests) {
    if (!roots.some((root) => root === 'Cargo.toml' || manifest.startsWith(root.slice(0, -'Cargo.toml'.length))))
      roots.push(manifest);
  }
  return roots;
}

export function packageRoots(tracked: string[]): { dir: string; installDir: string }[] {
  const files = new Set(tracked);
  return tracked
    .filter(
      (path) =>
        safeRelativePath(path) &&
        /(?:^|\/)package\.json$/.test(path) &&
        !path.split('/').some((part) => part.startsWith('.')),
    )
    .flatMap((path) => {
      const dir = path.slice(0, -'package.json'.length).replace(/\/$/, '');
      let installDir = dir;
      for (;;) {
        if (files.has((installDir ? installDir + '/' : '') + 'pnpm-lock.yaml')) return [{ dir, installDir }];
        if (!installDir) return [];
        installDir = installDir.split('/').slice(0, -1).join('/');
      }
    })
    .sort((a, b) => a.dir.localeCompare(b.dir));
}
