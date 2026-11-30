'use client';

import { useState } from 'react';
import { Icon } from './icons';

/** Copies a command for the person to paste into PowerShell, and says so for 2 s. */
export function CopyButton({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
    setTimeout(() => setCopied(null), 2000);
  };
  return (
    <button type="button" className="action main" onClick={() => void copy()} title={text}>
      <Icon name="copy" />
      <span aria-live="polite">{copied ? 'Copied' : copied === false ? 'Copy failed, select the line' : label}</span>
    </button>
  );
}
