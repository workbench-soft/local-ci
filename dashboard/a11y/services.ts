// The production server keeps its real pages, actions and data loaders. Only its
// external services answer from the existing demo fixture, in a private temp dir.
import '../demo/fake-github.ts';
import { conditionalFixtureResponse } from './conditional-response.ts';
import { cloudPolicyResponse } from './cloud-policy-service.ts';

const fixtureFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
  if (url.origin === 'https://api.github.com') {
    if (process.env.DEMO_STATE === 'failed' && url.pathname.endsWith('/jobs')) {
      return Promise.resolve(Response.json({ message: 'Step details are temporarily unavailable' }, { status: 503 }));
    }
    const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
    const policy = cloudPolicyResponse(url, method, init?.body);
    if (policy) return policy;
    if (method !== 'GET')
      throw new Error(`Unexpected GitHub write in the accessibility fixture: ${method} ${url.pathname}`);
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    if (url.pathname.endsWith('/actions/artifacts')) {
      if (process.env.DEMO_STATE === 'failed') {
        return Promise.resolve(
          Response.json({ message: 'Storage inventory is temporarily unavailable' }, { status: 503 }),
        );
      }
      return conditionalFixtureResponse(
        Response.json({ artifacts: [{ id: 90001, size_in_bytes: 2048, expired: false }] }),
        headers,
      );
    }
    return conditionalFixtureResponse(await fixtureFetch(input, init), headers);
  }
  if (['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    return fixtureFetch(input, init);
  }
  throw new Error(`Unexpected external request in the accessibility fixture: ${url.origin}${url.pathname}`);
};
