import { readdirSync, readFileSync } from 'node:fs';

const runner = new URL('../../runner/', import.meta.url);

/** runner/install.ps1 with the parts it loads, for the tests that look at its text. */
export function runnerInstallSource(): string {
  const parts = readdirSync(new URL('setup/', runner)).filter((name) => /^(runner|ci)-.*\.ps1$/.test(name));
  return ['install.ps1', ...parts.map((name) => `setup/${name}`)]
    .map((name) => readFileSync(new URL(name, runner), 'utf8'))
    .join('\n');
}
