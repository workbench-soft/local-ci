import type { previewStorageCleanup } from '@/status/storage-cleanup-actions';

type Preview = Extract<Awaited<ReturnType<typeof previewStorageCleanup>>, { ok: true }>;

function storageSize(bytes: number): string {
  return (bytes / 1024 ** 3).toFixed(2) + ' GiB';
}

/** What the cleanup deletes and keeps, for the person to confirm. */
export function cleanupQuestion(preview: Preview): string {
  return (
    `Clean GitHub storage for all apps?\n\n` +
    `Delete ${preview.artifacts} old Actions artifacts (~${storageSize(preview.artifactBytes)}) and ` +
    `${preview.releases} outdated APK releases.\n\n` +
    `Keep the latest published APK release for each of ${preview.keptApps} apps. ` +
    `Protect ${preview.protectedArtifacts} artifacts from unfinished workflow runs.\n` +
    (preview.skippedArchivedRepos ? `Skip ${preview.skippedArchivedRepos} archived repositories.\n` : '') +
    `This cannot be undone. No current build will be cancelled.`
  );
}
