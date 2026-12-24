import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './design-tokens.css';
import './shared-controls.css';
import './tokens.css';
import './styles.css';
import './trends.css';
import './run-recovery.css';
import './pr-overview.css';
import './accessibility-links.css';
import './cloud-providers.css';

export const metadata: Metadata = {
  title: 'Local CI',
  description: 'The self-hosted runner and the latest workflow runs of the org',
};

export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
