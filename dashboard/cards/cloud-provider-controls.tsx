'use client';

import { useState, useTransition } from 'react';
import { applyCloudProvider } from '@/status/cloud-policy-action';
import type { CloudProvider } from '@/status/cloud-policy';
import type { PolicySnapshot } from '@/status/cloud-policy-store';
import { settled } from '@/status/settle';

const providers = [
  ['blacksmith', 'Blacksmith'],
  ['oracle', 'Oracle'],
] as const;

export function CloudProviderControls({ snapshot }: { snapshot: PolicySnapshot }) {
  const [pending, startTransition] = useTransition();
  const [note, setNote] = useState<{ text: string; failed: boolean } | null>(null);

  function toggle(provider: CloudProvider) {
    setNote(null);
    startTransition(async () => {
      const result = await settled(applyCloudProvider(provider, !snapshot.policy[provider]));
      setNote(
        result.ok
          ? { text: 'Saved for the organization. The active router will apply the new routes.', failed: false }
          : { text: result.error, failed: true },
      );
    });
  }

  return (
    <div className="cloud-providers">
      <div className="cloud-provider-buttons" role="group" aria-label="Cloud provider routing">
        {providers.map(([provider, label]) => (
          <div key={provider} className="cloud-provider-option">
            <button
              type="button"
              className="action"
              aria-pressed={snapshot.policy[provider]}
              disabled={pending || !!snapshot.error}
              onClick={() => toggle(provider)}
            >
              {label}
            </button>
            <span className="muted small" aria-hidden="true">
              {snapshot.policy[provider] ? 'On' : 'Off'}
            </span>
          </div>
        ))}
      </div>
      <p className="muted small">
        Organization-wide CI routing only. Blacksmith may charge beyond its free allowance. Pausing it cancels known
        active Blacksmith jobs; existing Oracle jobs may finish.
      </p>
      {snapshot.error && (
        <p role="alert" className="action-error small">
          {snapshot.error}
        </p>
      )}
      {pending && (
        <p role="status" className="muted small">
          Saving cloud settings...
        </p>
      )}
      {note && (
        <p role={note.failed ? 'alert' : 'status'} className={note.failed ? 'action-error small' : 'muted small'}>
          {note.text}
        </p>
      )}
    </div>
  );
}
