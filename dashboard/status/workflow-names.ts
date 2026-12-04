export function checkWorkflow(name: string): boolean {
  return /^(checks|lint|(?:desktop|shuttrix|webos|android|ios) (?:checks|verification)|picture and video integration)$/i.test(
    name,
  );
}

export function releaseWorkflow(name: string): boolean {
  return /^(?:release(?: apk| play bundle| publish)?|(?:shuttrix|desktop|webos) release|deploy web|deploy site|deploy|site)(?: [a-f0-9]{40})?$/i.test(
    name,
  );
}
