import { noteAnswer, pageOverBudget } from './github-budget.ts';
import { resolveToken } from './github-auth.ts';
import { rateLimitUntil } from './github-rate-limit.ts';
import { githubThrottle, type BlockReason } from './github-throttle.ts';

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Sent = { response: Response } | { blocked: BlockReason };
const githubTimeoutMs = 20_000;

/** Called inside the process-wide concurrency gate. Reserve points only at actual dispatch. */
export async function dispatchGitHub(
  path: string,
  method: Method,
  extra: Record<string, string>,
  body: unknown,
  etag: string | undefined,
): Promise<Sent> {
  const gate = githubThrottle();
  const write = method !== 'GET';
  const hourlyBlocked = () => !write && pageOverBudget(Date.now(), gate.inFlight - 1);
  if (hourlyBlocked()) return { blocked: gate.refuse('hourly budget') };
  const token = await resolveToken();
  const init: RequestInit = {
    method,
    ...(body !== undefined && { body: JSON.stringify(body) }),
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(etag && { 'If-None-Match': etag }),
      ...extra,
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(githubTimeoutMs),
  };
  if (hourlyBlocked()) return { blocked: gate.refuse('hourly budget') };
  const blocked = gate.reserve(write);
  if (blocked) return { blocked };
  const response = await fetch(`https://api.github.com${path}`, init);
  noteAnswer(path, response);
  if (response.status === 403 || response.status === 429) {
    // The body distinguishes a secondary rate limit from an ordinary permission refusal.
    const headerUntil = rateLimitUntil(response, '');
    const until = headerUntil || rateLimitUntil(response, await response.text().catch(() => ''));
    if (until) gate.coolDown(until);
  }
  return { response };
}
