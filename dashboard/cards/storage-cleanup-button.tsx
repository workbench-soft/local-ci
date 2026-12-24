'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@workbench-soft/web-ui';
import { previewStorageCleanup, runStorageCleanupBatch } from '@/status/storage-cleanup-actions';
import { Icon } from './icons';
import { cleanupQuestion } from './storage-cleanup-question';

type Result = { error: boolean; text: string };

/** A deliberate, confirmed cleanup. Preview and deletion use the server's GitHub token, not browser credentials. */
export function StorageCleanupButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('');
  const [result, setResult] = useState<Result | null>(null);

  const clean = async () => {
    if (busy) return;
    setBusy(true);
    setResult(null);
    setStage('Checking repositories and releases…');
    try {
      const preview = await previewStorageCleanup();
      if (!preview.ok) {
        setResult({ error: true, text: preview.error });
        return;
      }
      if (!preview.artifacts && !preview.releases) {
        setResult({ error: false, text: 'Nothing to clean. Newest APK releases are already protected.' });
        return;
      }
      const confirmed = window.confirm(cleanupQuestion(preview));
      if (!confirmed) return;
      let finished = false;
      while (!finished) {
        const progress = await runStorageCleanupBatch(preview.planId);
        if (!progress.ok) {
          setResult({ error: true, text: `Cleanup interrupted: ${progress.error} Run it again to retry.` });
          return;
        }
        setStage(
          `Deleted ${progress.deletedArtifacts} artifacts and ${progress.deletedReleases} old releases; ` +
            `${progress.remaining} remaining…`,
        );
        finished = progress.done;
        if (finished) {
          setResult({
            error: progress.failed > 0,
            text:
              `Deleted ${progress.deletedArtifacts} artifacts and ${progress.deletedReleases} old APK releases.` +
              (progress.failed ? ` ${progress.failed} failed. ${progress.error ?? ''}` : '') +
              ' GitHub may take time to update the storage quota.',
          });
          router.refresh();
        }
      }
    } catch (error) {
      setResult({ error: true, text: error instanceof Error ? error.message : String(error) });
    } finally {
      setStage('');
      setBusy(false);
    }
  };

  return (
    <div className="storage-cleanup">
      <Button variant="danger" leadingIcon={<Icon name="trash" />} disabled={busy} onClick={clean}>
        {busy ? 'Cleaning GitHub storage…' : 'Clean old APK releases & artifacts'}
      </Button>
      <span className="muted small">
        Keeps the newest APK release per app and skips artifacts used by active builds. Other releases are untouched.
      </span>
      {busy && stage && (
        <span role="status" className="muted small">
          {stage}
        </span>
      )}
      {result && (
        <span
          role={result.error ? 'alert' : 'status'}
          className={result.error ? 'action-error small' : 'install-ok small'}
        >
          {result.text}
        </span>
      )}
    </div>
  );
}
