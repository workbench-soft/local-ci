import { noteAnswer } from './github-budget.ts';
import { orgStore } from './org-state.ts';
import { githubHint, resolveToken } from './github-auth.ts';

/** A GET through callGitHub, so it shares the ETag of every other read of the same path. */
export async function getJson<T>(path: string, accept?: string): Promise<T> {
  return JSON.parse(await (await callGitHub(path, 'GET', accept ? { Accept: accept } : {})).text()) as T;
}

const etaggedMax = 1500;
// A bigger answer is read again in full rather than kept.
const etaggedBodyMax = 2_000_000;

function keepAnswer(etagged: ReturnType<typeof orgStore>['etagged'], key: string, etag: string, body: string): void {
  etagged.delete(key);
  if (body.length > etaggedBodyMax) return;
  etagged.set(key, { etag, body });
  if (etagged.size > etaggedMax) etagged.delete(etagged.keys().next().value as string);
}

// Node waits 5 min for a stalled answer, and the sweep and the page would wait with it.
const githubTimeoutMs = 20_000;

/** The HTTP status of an error from callGitHub, or null for any other error. */
export function githubStatus(error: unknown): number | null {
  const status = (error as { githubStatus?: unknown } | null)?.githubStatus;
  return typeof status === 'number' ? status : null;
}

/** One GitHub API call with the page's token. A status outside 2xx and 304 throws with the path in the message. */
export async function callGitHub(
  path: string,
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'GET',
  extra: Record<string, string> = {},
  body?: unknown,
): Promise<Response> {
  // Every GET sends the ETag of its last answer, so an unchanged answer costs no quota.
  const etagged = orgStore().etagged;
  const key = method === 'GET' ? `${extra.Accept ?? ''} ${path}` : null;
  const kept = key ? etagged.get(key) : undefined;
  const response = await fetch(`https://api.github.com${path}`, {
    method,
    ...(body !== undefined && { body: JSON.stringify(body) }),
    headers: {
      Authorization: `Bearer ${await resolveToken()}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(kept && { 'If-None-Match': kept.etag }),
      ...extra,
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(githubTimeoutMs),
  });
  noteAnswer(path, response);
  if (key && kept && response.status === 304) {
    keepAnswer(etagged, key, kept.etag, kept.body);
    return new Response(kept.body, { status: 200, headers: response.headers });
  }
  const etag = response.headers.get('etag');
  if (key && etag && response.ok) {
    const text = await response.text();
    keepAnswer(etagged, key, etag, text);
    return new Response(text, { status: response.status, headers: response.headers });
  }
  if (!response.ok && response.status !== 304) {
    // A plain property, so the check works across the bundle copies of this module.
    throw Object.assign(new Error(`GitHub answered ${response.status} to ${method} ${path}.${githubHint(response)}`), {
      githubStatus: response.status,
    });
  }
  return response;
}
