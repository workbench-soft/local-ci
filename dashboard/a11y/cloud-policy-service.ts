let value: string | null = null;
const variable = 'LOCALCI_CLOUD_PROVIDERS';
const path = '/orgs/acme-apps/actions/variables';

export function cloudPolicyResponse(url: URL, method: string, body: unknown): Response | null {
  if (url.pathname === `${path}/${variable}` && method === 'GET')
    return value === null ? Response.json({}, { status: 404 }) : Response.json({ name: variable, value });
  if (
    (url.pathname === path && method === 'POST') ||
    (url.pathname === `${path}/${variable}` && method === 'PATCH')
  ) {
    const data = JSON.parse(String(body)) as { name: string; value: string };
    if (data.name !== variable) return null;
    value = data.value;
    return new Response(null, { status: 204 });
  }
  return null;
}
