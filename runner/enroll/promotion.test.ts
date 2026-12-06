import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { machineFor } from './machine.ts';
import { saveLiteProof, upgradeLite } from './promotion.ts';
import type { Enrollment, Registration } from './types.ts';
const registration: Registration = { agentId: 42, agentName: 'lite-machine', gitHubUrl: 'https://github.com/workbench-soft' };
const enrollment: Enrollment = {
  id: 'a'.repeat(32), secret: 'b'.repeat(43), token: 'transient',
  login: 'member', runnerName: registration.agentName, runnerGroup: 'Default',
  expiresAt: new Date(Date.now() + 600000).toISOString(),
};
test('Lite proof contains no GitHub token and is scoped to the original runner', async () => {
  const root = await mkdtemp(join(tmpdir(), 'lite-proof-'));
  try {
    const machine = { ...machineFor('darwin', 'arm64', root, 'lite'), root };
    await saveLiteProof(machine, enrollment, registration);
    const saved = await readFile(join(root, '.lite-promotion.json'), 'utf8');
    assert.ok(!saved.includes(enrollment.token));
    assert.deepEqual(JSON.parse(saved), {
      id: enrollment.id, secret: enrollment.secret,
      runnerId: registration.agentId, runnerName: registration.agentName,
    });
    await assert.rejects(saveLiteProof(machine, enrollment, registration), /EEXIST/);
    await saveLiteProof({ ...machine, tier: 'full' }, enrollment, registration);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('missing Lite proof fails closed rather than falsely reporting a Full upgrade', async () => {
  const root = await mkdtemp(join(tmpdir(), 'lite-no-proof-'));
  try {
    const machine = { ...machineFor('darwin', 'arm64', root, 'full'), root };
    await writeFile(join(root, '.env'), 'PATH=/usr/bin\n');
    await assert.rejects(upgradeLite(machine, registration), /still Lite.*proof is missing/);
    await writeFile(join(root, '.env'), 'PATH=/usr/bin\nANDROID_HOME=\/android\n');
    assert.equal(await upgradeLite(machine, registration), false);
  } finally { await rm(root, { recursive: true, force: true }); }
});
