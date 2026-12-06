import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { request, requireReady } from './http.ts';
import { confirmLocalListener, restartService } from './service.ts';
import { writeEnvironment } from './environment.ts';
import { needsLiteProof } from './promotion-state.ts';
import type { Enrollment, Machine, Registration } from './types.ts';
interface Proof { id: string; secret: string; runnerId: number; runnerName: string }
const filename = (machine: Machine) => join(machine.root, '.lite-promotion.json');
export async function saveLiteProof(machine: Machine, e: Enrollment, r: Registration) {
  if (machine.tier !== 'lite') return;
  const value: Proof = { id: e.id, secret: e.secret, runnerId: r.agentId, runnerName: r.agentName };
  await writeFile(filename(machine), JSON.stringify(value), { mode: 0o600, flag: 'wx' });
}
async function readProof(machine: Machine, r: Registration): Promise<Proof | null> {
  let value: Proof;
  try { value = JSON.parse(await readFile(filename(machine), 'utf8')); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new Error('Lite upgrade proof is unreadable; existing registration is preserved.');
  }
  if (!/^[a-f0-9]{32}$/.test(value.id) || !/^[\w-]{43}$/.test(value.secret) ||
      value.runnerId !== r.agentId || value.runnerName !== r.agentName)
    throw new Error('Lite upgrade proof does not match this registered runner.');
  return value;
}
async function phase(proof: Proof, name: 'prepare' | 'complete') {
  const response = await request(`/v1/enrollments/${proof.id}/promote`, {
    method: 'POST', secret: proof.secret,
    body: { phase: name, runnerId: proof.runnerId, runnerName: proof.runnerName },
  });
  if (response.status === 200 && ['ready', 'full'].includes(String(response.body.status))) return true;
  if (response.status === 404 && name === 'prepare') return 'unconfirmed';
  if (response.status === 202 && response.body.status === 'busy') return false;
  throw new Error('GitHub could not safely promote this runner. Its current registration is preserved.');
}
async function resumeOnline(proof: Proof) {
  const response = await request(`/v1/enrollments/${proof.id}/complete`, {
    method: 'POST', secret: proof.secret,
    body: { runnerId: proof.runnerId, runnerName: proof.runnerName },
  });
  if (response.status === 200 && response.body.status === 'online') return;
  if (response.status === 202 && response.body.status === 'pending') return;
  throw new Error('Lite registration confirmation expired. Existing runner was not changed; an owner must recover it.');
}
async function waitForPhase(proof: Proof, name: 'prepare' | 'complete') {
  for (let attempt = 0; attempt < 60; attempt++) {
    const outcome = await phase(proof, name);
    if (outcome === true) return;
    if (outcome === 'unconfirmed') await resumeOnline(proof);
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new Error('The Lite runner is still busy or offline. Rerun the same setup command later.');
}
export async function upgradeLite(machine: Machine, r: Registration): Promise<boolean> {
  if (machine.tier !== 'full') return false;
  const proof = await readProof(machine, r);
  if (!proof) {
    if (await needsLiteProof(machine)) {
      throw new Error('This runner is still Lite, but its upgrade proof is missing. No labels were changed.');
    }
    return false;
  }
  await requireReady();
  console.log('\nFull tools installed. Draining Lite jobs before updating runner labels…');
  await waitForPhase(proof, 'prepare');
  await writeEnvironment(machine);
  await restartService(machine);
  await confirmLocalListener(machine, Date.now());
  await waitForPhase(proof, 'complete');
  await rm(filename(machine));
  console.log('\nUpgraded to Full. Runner registration and identity were preserved.');
  return true;
}
