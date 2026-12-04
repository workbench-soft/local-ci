/** Never let an automatic source repair edit permissions, workflows, dependencies, or instructions. */
export function repairablePath(path: string, ai = false): boolean {
  if (
    !path ||
    path.includes('\\') ||
    path.split('/').some((part) => !part || part === '..' || part.startsWith('.')) ||
    /(?:^|\/)(?:AGENTS|CLAUDE|GEMINI|CODEOWNERS|SECURITY|LICENSE)(?:\.|$)/i.test(path) ||
    /(?:^|\/)(?:package|tsconfig[^/]*|app\.config|vite\.config|next\.config|eslint[^/]*|oxlint[^/]*|oxfmt[^/]*|pyproject|Cargo|mise|build\.gradle|settings\.gradle|gradle\.properties)(?:\.|$)/i.test(
      path,
    ) ||
    /(?:lock(?:file)?|\.lock)(?:\.|$)/i.test(path)
  )
    return false;
  if (
    ai &&
    /(?:^|\/)(?:tests?|__tests__|specs?|fixtures?|docs?|scripts?|config)(?:\/|$)|(?:\.test|\.spec|_test)(?:\.|$)|(?:^|\/)test_/i.test(
      path,
    )
  )
    return false;
  return (
    ai
      ? /\.(?:[cm]?[jt]sx?|py|kt|rs|java|swift)$/i
      : /\.(?:[cm]?[jt]sx?|py|kt|kts|rs|java|swift|css|scss|html|md|json|yaml|yml|sh)$/i
  ).test(path);
}

export function repairBranch(sha: string): string {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid base revision');
  return 'ci-heal/' + sha;
}
