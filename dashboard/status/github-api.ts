import { noteAnswer, pageOverBudget } from './github-budget.ts';
import { orgStore } from './org-state.ts';
import { githubHint, resolveToken } from './github-auth.ts';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type GitHubAnswer = { response: Response; text?: string };

/** A GET sharing ETags with callGitHub, without re-encoding cached JSON. */
export async function getJson<T>(path: string, accept?: string): Promise<T> {
  const { response, text } = await requestGitHub(path, 'GET', accept ? { Accept: accept } : {});
  return JSON.parse(text ?? (await response.text())) as T;
}

const etaggedMax = 1500;
// Run jobs have their own caches in run-jobs.ts. Kept here they pushed out the runs lists: 591 paid in 10 min.
const ownCache = /\/actions\/runs\/\d+\/(attempts\/\d+\/)?jobs\b/;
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
  method: Method = 'GET',
  extra: Record<string, string> = {},
  body?: unknown,
): Promise<Response> {
  const { response, text } = await requestGitHub(path, method, extra, body);
  if (text === undefined) return response;
  return new Response(text, { status: response.status === 304 ? 200 : response.status, headers: response.headers });
}

async function requestGitHub(
  path: string,
  method: Method,
  extra: Record<string, string>,
  body?: unknown,
): Promise<GitHubAnswer> {
  // Every GET sends the ETag of its last answer, so an unchanged answer costs no quota.
  const etagged = orgStore().etagged;
  const key = method === 'GET' && !ownCache.test(path) ? `${extra.Accept ?? ''} ${path}` : null;
  const kept = key ? etagged.get(key) : undefined;
  // Past its share of the hour a read goes unsent, so the agents on the same token keep the rest.
  // Writes, such as a cancel, still go.
  if (method === 'GET' && pageOverBudget()) {
    if (kept) return { response: new Response(null, { status: 304 }), text: kept.body };
    throw Object.assign(new Error(`The page holds back ${method} ${path} to leave the GitHub quota to the agents.`), {
      githubStatus: 429,
    });
  }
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
    return { response, text: kept.body };
  }
  const etag = response.headers.get('etag');
  if (key && etag && response.ok) {
    const text = await response.text();
    keepAnswer(etagged, key, etag, text);
    return { response, text };
  }
  if (!response.ok && response.status !== 304) {
    // A plain property, so the check works across the bundle copies of this module.
    throw Object.assign(new Error(`GitHub answered ${response.status} to ${method} ${path}.${githubHint(response)}`), {
      githubStatus: response.status,
    });
  }
  return { response };
}
