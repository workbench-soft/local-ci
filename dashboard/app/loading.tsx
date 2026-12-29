'use client';
import { useTranslation } from 'react-i18next';
export default function LoadingBuilds() {
  const { t } = useTranslation();
  return (
    <main aria-busy="true" aria-live="polite">
      <h1>{t('loading')}</h1>
      <div className="card skeleton" aria-hidden="true" />
    </main>
  );
}
