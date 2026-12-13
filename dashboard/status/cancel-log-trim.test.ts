import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { keptLines, readCancels, recordCancel } from './cancel-log.ts';

test('a failed trim preserves the journal and the next append can trim it', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'local-ci-cancel-trim-'));
  const file = join(dir, 'cancel.jsonl');
  const previous = process.env.CANCEL_REASONS_FILE;
  process.env.CANCEL_REASONS_FILE = file;
  try {
    const old = JSON.stringify({ repo: 'old', runId: 1, words: 'x'.repeat(500), at: '2026-01-01T00:00:00Z' });
    const original = `${Array.from({ length: 2500 }, () => old).join('\n')}\n`;
    await writeFile(file, original, 'utf8');
    await mkdir(`${file}.tmp`);
    await recordCancel('app', 999, 'First stop');
    const retained = await readFile(file, 'utf8');
    assert.ok(retained.startsWith(original));
    assert.equal(retained.split('\n').filter(Boolean).length, 2501);
    assert.equal((await readCancels()).get(999)?.words, 'First stop');

    await rm(`${file}.tmp`, { recursive: true });
    await recordCancel('app', 1000, 'Second stop');
    assert.equal((await readFile(file, 'utf8')).split('\n').filter(Boolean).length, keptLines);
    assert.equal((await readCancels()).get(999)?.words, 'First stop');
    assert.equal((await readCancels()).get(1000)?.words, 'Second stop');
  } finally {
    if (previous === undefined) delete process.env.CANCEL_REASONS_FILE;
    else process.env.CANCEL_REASONS_FILE = previous;
    await rm(dir, { recursive: true, force: true });
  }
});
