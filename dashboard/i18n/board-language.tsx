'use client';
import { createInstance } from 'i18next';
import { useState, type ReactNode } from 'react';
import { I18nextProvider, useTranslation } from 'react-i18next';
import { resources, languages } from './resources';
export function BoardLanguage({ lang, children }: { lang: string; children: ReactNode }) {
  const [instance] = useState(() => {
    const i18n = createInstance();
    void i18n.init({
      lng: lang,
      fallbackLng: 'en',
      resources,
      initAsync: false,
      interpolation: { escapeValue: false },
    });
    return i18n;
  });
  return <I18nextProvider i18n={instance}>{children}</I18nextProvider>;
}
export function LanguagePicker() {
  const { t, i18n } = useTranslation();
  return (
    <select
      className="board-lang"
      aria-label={t('language')}
      value={i18n.language}
      onChange={(e) => {
        document.cookie = 'ci-language=' + e.target.value + '; Max-Age=31536000; SameSite=Strict; Path=/';
        location.reload();
      }}
    >
      {languages.map((code) => (
        <option key={code} value={code}>
          {new Intl.DisplayNames([code], { type: 'language' }).of(code)}
        </option>
      ))}
    </select>
  );
}
