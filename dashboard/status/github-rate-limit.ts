/** Rate-limit responses can carry either seconds or an HTTP-date in Retry-After. */
function retryAfterTime(value: string | null, now: number): number {
  if (!value) return 0;
  const time = /^\d+$/.test(value) ? now + Number(value) * 1000 : Date.parse(value);
  return Number.isFinite(time) && time > now ? time : 0;
}

/** An ordinary permission 403 does not stop unrelated GitHub calls. */
export function rateLimitUntil(
  response: Pick<Response, 'status' | 'headers'>,
  message: string,
  now = Date.now(),
): number {
  if (response.status !== 403 && response.status !== 429) return 0;
  const primary = response.headers.get('x-ratelimit-remaining') === '0';
  const retryAfter = response.headers.get('retry-after');
  if (
    !primary &&
    response.status !== 429 &&
    retryAfter === null &&
    !/secondary rate limit|abuse detection/i.test(message)
  ) {
    return 0;
  }
  const reset = primary ? Number(response.headers.get('x-ratelimit-reset')) * 1000 : 0;
  const until = Math.max(Number.isFinite(reset) ? reset : 0, retryAfterTime(retryAfter, now));
  // GitHub asks clients to wait at least a minute on a secondary limit without Retry-After.
  return until > now ? until : now + 60_000;
}
