import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { languages } from './resources';

export const language = cache(async () => {
  const chosen = (await cookies()).get('ci-language')?.value;
  const preferred = (await headers()).get('accept-language')?.split(',') ?? [];
  for (const item of [chosen ?? '', ...preferred]) {
    const code = item.trim().toLowerCase().split(/[;-]/)[0];
    if (languages.includes(code)) return code;
  }
  return 'en';
});
