import { createHash } from 'node:crypto';

/** Stable demo bodies support the same conditional GET contract as GitHub. */
export async function conditionalFixtureResponse(response: Response, requestHeaders: Headers): Promise<Response> {
  if (response.status !== 200) return response;
  const body = await response.text();
  const headers = new Headers(response.headers);
  const etag = '"' + createHash('sha256').update(body).digest('hex') + '"';
  headers.set('etag', etag);
  return requestHeaders.get('if-none-match') === etag
    ? new Response(null, { status: 304, headers })
    : new Response(body, { status: response.status, headers });
}
