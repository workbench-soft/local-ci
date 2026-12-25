import type { Page } from 'playwright';

export type Answer = 'accept' | 'dismiss';
export type PageEvents = {
  /** Browser confirmations, each one answered as soon as it opens. */
  dialogs: { type: string; message: string }[];
  /** Replies of the server actions the page called. */
  actions: { status: number; body: string }[];
  errors: string[];
};

export function recordEvents(page: Page, answer: Answer): PageEvents {
  const events: PageEvents = { dialogs: [], actions: [], errors: [] };
  page.on('pageerror', (error) => events.errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') events.errors.push(message.text());
  });
  page.on('dialog', async (dialog) => {
    await dialog[answer]();
    events.dialogs.push({ type: dialog.type(), message: dialog.message() });
  });
  page.on('response', async (response) => {
    const request = response.request();
    if (request.method() !== 'POST' || !request.headers()['next-action']) return;
    // A page that closes first takes the body with it, and a step that waits for the reply then fails.
    const body = await response.text().catch(() => null);
    if (body !== null) events.actions.push({ status: response.status(), body });
  });
  return events;
}
