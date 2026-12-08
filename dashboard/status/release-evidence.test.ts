import assert from 'node:assert/strict';
import { test } from 'node:test';
import { publicationSucceeded } from './release-evidence.ts';

const step = (name: string, conclusion = 'success') => ({ name, conclusion });
const job = (steps: ReturnType<typeof step>[]) => ({ conclusion: 'success', steps });

test('the observed green publisher with skipped release steps has no publication evidence', () => {
  assert.equal(
    publicationSucceeded(
      job([
        step('Find the build of this commit'),
        step('Run sh .github/scripts/cache-gzip.sh'),
        step('Tag the commit and publish the release', 'skipped'),
        step('Recheck Checks and publish the release', 'skipped'),
        step('Send the bundle to Google Play', 'skipped'),
      ]),
    ),
    false,
  );
});

test('successful publishing and deployment steps count, including the actual shared release step', () => {
  for (const name of [
    'Tag the commit and publish the release',
    'Recheck Checks and publish the release',
    'Publish a GitHub release',
    'Deploy web',
    'Publish site',
    'Run actions/deploy-pages@sha',
    'Run pnpm exec wrangler pages deploy dist',
    'Send the bundle to Google Play',
    'Upload to App Store Connect',
  ])
    assert.equal(publicationSucceeded(job([step(name)])), true, name);
});

test('setup, cache, reports, failed or skipped steps and absent jobs cannot clear a failure', () => {
  for (const name of [
    'Find the published release',
    'Check whether to publish the release',
    'Recheck Checks before publishing the release',
    'Recheck Checks and publish the release notes',
    'Post Recheck Checks and publish the release',
    'Upload test artifacts',
    'Upload the review screenshots',
    'Restore release cache',
    'Post Run actions/deploy-pages@sha',
    'Deploy web (dry run)',
    'Publish site preview',
    'Publish release notes',
    'Publish release summary',
    'Publish release announcement',
    'Upload Google Play screenshots',
    'Run echo wrangler deploy',
    'Run echo actions/deploy-pages@sha',
    'Run pnpm exec wrangler deploy --help',
    'Run wrangler pages deploy --version',
    'Run wrangler deploy -h',
  ])
    assert.equal(publicationSucceeded(job([step(name)])), false, name);
  for (const conclusion of ['skipped', 'failure', 'cancelled']) {
    assert.equal(publicationSucceeded(job([step('Publish the release', conclusion)])), false);
    assert.equal(publicationSucceeded(job([step('Recheck Checks and publish the release', conclusion)])), false);
    assert.equal(publicationSucceeded({ conclusion, steps: [step('Publish the release')] }), false);
  }
  assert.equal(publicationSucceeded({ conclusion: 'success' }), false);
});
