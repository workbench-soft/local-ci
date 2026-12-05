import { createHash, randomBytes } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { request, type JsonResponse } from "./http.ts";
import { openBrowser } from "./command.ts";
import { BROKER, ORGANIZATION, type Enrollment, type Machine, type Registration } from "./types.ts";

export function readCredential(body: Record<string, unknown>): Omit<Enrollment, "id" | "secret"> {
  if (
    body.status !== "ready" ||
    body.org !== ORGANIZATION ||
    typeof body.token !== "string" ||
    !/^[A-Za-z0-9_\-]{10,256}$/.test(body.token) ||
    typeof body.login !== "string" ||
    !/^[a-zA-Z0-9-]{1,39}$/.test(body.login) ||
    typeof body.runnerName !== "string" ||
    !/^[a-zA-Z0-9_.-]{1,64}$/.test(body.runnerName) ||
    body.runnerGroup !== "Default" ||
    typeof body.expiresAt !== "string" ||
    Date.parse(body.expiresAt) <= Date.now() + 30_000 ||
    !Number.isFinite(Date.parse(body.expiresAt))
  )
    throw new Error("Invalid or expired registration credential. Run setup again.");
  return {
    token: body.token,
    login: body.login,
    runnerName: body.runnerName,
    runnerGroup: body.runnerGroup,
    expiresAt: body.expiresAt,
  };
}

export function sessionError(response: JsonResponse): Error {
  const message =
    response.status === 403
      ? "Sign-in was declined or this account is not an active workbench-soft member."
      : response.status === 429
        ? "Too many enrollment attempts. Wait before trying again."
        : response.status === 410
          ? "This sign-in session expired or was already used. Run setup again."
          : "Enrollment could not finish. Run setup again; if it repeats, ask an organization owner to check the enrollment service.";
  return new Error(message);
}

export async function enroll(machine: Machine): Promise<Enrollment> {
  const secret = randomBytes(32).toString("base64url");
  const clientSecretHash = createHash("sha256").update(secret).digest("hex");
  const response = await request("/v1/enrollments", {
    method: "POST",
    body: {
      clientSecretHash,
      machineName: machine.machineName,
      platform: machine.platform,
      arch: machine.arch,
      tier: machine.tier,
    },
  });
  const { id, authorizeUrl, expiresAt } = response.body;
  if (response.status !== 201 && response.status !== 200) throw sessionError(response);
  if (
    typeof id !== "string" ||
    !/^[a-zA-Z0-9_-]{16,80}$/.test(id) ||
    typeof authorizeUrl !== "string" ||
    !authorizeUrl.startsWith(`${BROKER}/authorize/`) ||
    typeof expiresAt !== "string" ||
    !Number.isFinite(Date.parse(expiresAt))
  )
    throw new Error("Invalid sign-in session.");
  console.log(
    "\nSign in to GitHub in your browser, then approve this computer. Keep this terminal open.",
  );
  await openBrowser(authorizeUrl, machine.platform);
  const deadline = Math.min(Date.parse(expiresAt), Date.now() + 15 * 60_000);
  while (Date.now() < deadline) {
    await setTimeout(3000);
    const polled = await request(`/v1/enrollments/${id}`, { secret });
    if (polled.status === 202 && polled.body.status === "pending") continue;
    if (polled.status !== 200) throw sessionError(polled);
    return { id, secret, ...readCredential(polled.body) };
  }
  throw new Error("Sign-in timed out after 15 minutes. Run setup again when you are ready.");
}

export async function confirmOnline(
  enrollment: Enrollment,
  registration: Registration,
): Promise<void> {
  for (let attempt = 0; attempt < 30; attempt++) {
    const response = await request(`/v1/enrollments/${enrollment.id}/complete`, {
      method: "POST",
      secret: enrollment.secret,
      body: { runnerId: registration.agentId, runnerName: registration.agentName },
    });
    if (response.status === 200 && response.body.status === "online") return;
    if (response.status !== 202) throw sessionError(response);
    await setTimeout(3000);
  }
  throw new Error(
    "The runner is registered, but GitHub has not reported it online. Check the _diag logs in its folder and run setup again.",
  );
}
