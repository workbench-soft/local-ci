import { BROKER } from "./types.ts";

const responseLimit = 16_384;
const connectionError =
  "Cannot reach Workbench enrollment. Check your connection and run the command again.";

async function readResponse(response: Response): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let content = "";
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read().catch(() => {
        throw new Error(connectionError);
      });
      if (done) return content + decoder.decode();
      size += value.byteLength;
      if (size > responseLimit) {
        // Stop receiving an oversized response rather than buffering it all.
        void reader.cancel().catch(() => {});
        throw new Error("Unexpected enrollment response.");
      }
      content += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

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
    throw new Error(connectionError);
  }
  const content = await readResponse(response);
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
