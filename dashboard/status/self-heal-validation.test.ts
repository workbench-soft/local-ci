import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  failedRequirements,
  mergeRequirements,
  missingValidation,
  substantiveValidation,
  type ValidationJob,
} from './self-heal-validation.ts';

const original: ValidationJob[] = [
  { name: 'lint:web', conclusion: 'failure', steps: [{ name: 'Run mise run lint', conclusion: 'failure' }] },
  { name: 'lint:rust', conclusion: 'success' },
];
const requirements = failedRequirements(12, original);
const green: ValidationJob[] = [
  { name: 'lint:web', conclusion: 'success', steps: [{ name: 'Run mise run lint', conclusion: 'success' }] },
];

test('the specific failed job and step must pass, not merely the workflow or another job', () => {
  assert.deepEqual(requirements, [{ workflow: 12, job: 'lint:web', steps: ['Run mise run lint'] }]);
  assert.deepEqual(missingValidation(requirements, green), []);
  assert.deepEqual(missingValidation(requirements, [{ name: 'lint:rust', conclusion: 'success' }]), ['lint:web']);
  assert.deepEqual(missingValidation(requirements, [{ name: 'lint:web', conclusion: 'skipped' }]), ['lint:web']);
  assert.deepEqual(
    missingValidation(requirements, [
      { name: 'lint:web', conclusion: 'success', steps: [{ name: 'Run mise run lint', conclusion: 'skipped' }] },
    ]),
    ['lint:web / Run mise run lint'],
  );
});

test('follow-up verification accumulates requirements across jobs and workflows', () => {
  const added = failedRequirements(12, [
    { name: 'lint:web', conclusion: 'failure', steps: [{ name: 'Run typecheck', conclusion: 'failure' }] },
  ]);
  const other = failedRequirements(13, [{ name: 'test', conclusion: 'timed_out' }]);
  const combined = mergeRequirements(mergeRequirements(requirements, added), other);
  assert.deepEqual(combined, [
    { workflow: 12, job: 'lint:web', steps: ['Run mise run lint', 'Run typecheck'] },
    { workflow: 13, job: 'test', steps: [] },
  ]);
  assert.deepEqual(mergeRequirements(combined, requirements), combined);
  assert.deepEqual(requirements[0].steps, ['Run mise run lint']);
});

test('AI validation does not accept setup or skipped tests as substantive evidence', () => {
  const job = (name: string, conclusion = 'success'): ValidationJob => ({
    name: 'checks',
    conclusion: 'success',
    steps: [{ name, conclusion }],
  });
  assert.equal(substantiveValidation([job('Setup build environment')]), false);
  assert.equal(substantiveValidation([job('Restore test cache')]), false);
  assert.equal(substantiveValidation([job('Run mise run test', 'skipped')]), false);
  assert.equal(substantiveValidation([job('Run mise run test')]), true);
  assert.equal(substantiveValidation([job('Run pnpm typecheck')]), true);
});
