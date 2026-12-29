import { language } from '@/i18n/language';
import { BoardLanguage } from '@/i18n/board-language';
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

export default async function AppShell({ children }: { children: ReactNode }) {
  const lang = await language();
  return (
    <html lang={lang}>
      <body>
        <BoardLanguage lang={lang}>{children}</BoardLanguage>
      </body>
    </html>
  );
}
