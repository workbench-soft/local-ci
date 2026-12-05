import { BROKER } from "./types.ts";

export interface JsonResponse {
  status: number;
  body: Record<string, unknown>;
}
export async function request(
  path: string,
  options: {
    method?: string;
    body?: object;
    secret?: string;
  } = {},
  transport: typeof fetch = fetch,
): Promise<JsonResponse> {
  if (!/^\/(health|v1\/enrollments(?:\/[a-zA-Z0-9_-]+(?:\/(?:complete|promote))?)?)$/.test(path)) {
    throw new Error("Invalid enrollment endpoint.");
  }
  let response: Response;
  try {
    response = await transport(`${BROKER}${path}`, {
      method: options.method ?? "GET",
      redirect: "error",
      // Completion checks runner and group state through several GitHub reads.
      signal: AbortSignal.timeout(/\/(?:complete|promote)$/.test(path) ? 60_000 : 20_000),
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.secret ? { Authorization: `Bearer ${options.secret}` } : {}),
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    });
  } catch {
    throw new Error(
      "Cannot reach Workbench enrollment. Check your connection and run the command again.",
    );
  }
  const content = await response.text();
  if (content.length > 16_384) throw new Error("Unexpected enrollment response.");
  let body: unknown;
  try {
    body = JSON.parse(content);
  } catch {
    throw new Error("Enrollment did not return a valid response.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new Error("Invalid enrollment response.");
  return { status: response.status, body: body as Record<string, unknown> };
}

export async function requireReady(transport: typeof fetch = fetch): Promise<void> {
  const response = await request("/health", {}, transport);
  if (response.status !== 200 || response.body.ready !== true) {
    throw new Error(
      "Workbench enrollment is not enabled yet. An organization owner must finish the one-time GitHub App setup at https://workbench-soft.com/runners/. No runner was registered.",
    );
  }
}
