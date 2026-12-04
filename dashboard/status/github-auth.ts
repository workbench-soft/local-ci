import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
let ghToken: string | null = null;

// What a person can do about the two answers that stop the whole page.
export function githubHint(response: Response): string {
  if (response.status === 401) return ' The token was refused. Run gh auth login, then dashboard\\install.ps1.';
  const reset = Number(response.headers.get('x-ratelimit-reset'));
  if (
    (response.status === 403 || response.status === 429) &&
    response.headers.get('x-ratelimit-remaining') === '0' &&
    reset
  ) {
    return ` The rate limit is used up until ${new Date(reset * 1000).toLocaleTimeString()}.`;
  }
  return '';
}

// The boot task can't reach the gh login, so install.ps1 leaves GITHUB_TOKEN in .env.local.
export async function resolveToken(): Promise<string> {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN;
  if (!ghToken) ghToken = (await execFileAsync('gh', ['auth', 'token'])).stdout.trim();
  return ghToken;
}
