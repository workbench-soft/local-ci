import { mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import './fake-history.ts';

export const org = 'acme-apps';
// The state the pictures show: busy (the default), idle, failed, down or empty.
export const state = process.env.DEMO_STATE ?? 'busy';
process.env.RUNNER_ORG = org;
process.env.GITHUB_TOKEN = 'demo';
export const now = Date.now();
export const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

// Cancellation history reads the reasons of cancelled runs from a JSONL file, so the demo points that
// read at a file of its own and writes the story of run 301 into it.
const cancelFile = join(tmpdir(), 'local-ci-demo-cancel-reasons.jsonl');
process.env.CANCEL_REASONS_FILE = cancelFile;
writeFileSync(
  cancelFile,
  `${JSON.stringify({ repo: 'servohop', runId: 301, words: 'A newer commit started the same build', at: ago(22), outcome: 'accepted', cause: { kind: 'superseded', runId: 304, url: `https://github.com/${org}/servohop/actions/runs/304`, sha: 'b41c9e07d2' } })}\n`,
);

// Four runners on this PC, in a home folder of their own.
const home = join(tmpdir(), 'local-ci-demo-home');
export const runners = ['BUILD-PC', 'BUILD-PC-2', 'BUILD-PC-3', 'BUILD-PC-4'];
export const folders = runners.map((_, i) => (i ? `${org}-${i + 1}` : org));
folders.forEach((folder, i) => {
  const diag = join(home, 'actions-runner', folder, '_diag');
  mkdirSync(diag, { recursive: true });
  writeFileSync(join(home, 'actions-runner', folder, '.runner'), JSON.stringify({ agentName: runners[i] }));
  const log = join(diag, 'Worker_1.log');
  writeFileSync(log, '');
  const seen = new Date(now - (i + 1) * 9 * 60_000);
  utimesSync(log, seen, seen);
});
process.env.USERPROFILE = home;
