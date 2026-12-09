import { orgStore } from './org-state.ts';
import { githubHint } from './github-auth.ts';
import { githubThrottle, type BlockReason } from './github-throttle.ts';
import { dispatchGitHub, type Method } from './github-transport.ts';

type GitHubAnswer = { response: Response; text?: string };

/** Use requireFresh for inventory that must be revalidated before a write. */
export async function getJson<T>(path: string, accept?: string, requireFresh = false): Promise<T> {
  const { response, text } = await requestGitHub(path, 'GET', accept ? { Accept: accept } : {}, undefined, requireFresh);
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

function heldBack(path: string, method: Method, key: string | null, reason: BlockReason): GitHubAnswer {
  const kept = key ? orgStore().etagged.get(key) : undefined;
  if (kept) return { response: new Response(null, { status: 304 }), text: kept.body };
  throw Object.assign(new Error(`The page holds back ${method} ${path}: ${reason}.`), { githubStatus: 429 });
}

async function requestGitHub(
  path: string,
  method: Method,
  extra: Record<string, string>,
  body?: unknown,
  requireFresh = false,
): Promise<GitHubAnswer> {
  const key = method === 'GET' && !ownCache.test(path) ? `${extra.Accept ?? ''} ${path}` : null;
  const answer = await githubThrottle().run(method !== 'GET', () =>
    requestInSlot(path, method, extra, body, key, requireFresh),
  );
  return answer ?? heldBack(path, method, requireFresh ? null : key, 'queue timeout');
}

async function requestInSlot(
  path: string,
  method: Method,
  extra: Record<string, string>,
  body: unknown,
  key: string | null,
  requireFresh: boolean,
): Promise<GitHubAnswer> {
  const etagged = orgStore().etagged;
  const kept = key ? etagged.get(key) : undefined;
  const sent = await dispatchGitHub(path, method, extra, body, kept?.etag);
  if ('blocked' in sent) return heldBack(path, method, requireFresh ? null : key, sent.blocked);
  const response = sent.response;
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
