export const notes: Record<number, string[]> = {
  2010: ['Process completed with exit code 1.'],
  3010: ['The run was canceled forcefully by @acme-bot.'],
  7010: [
    'The self-hosted runner: BUILD-PC-2 lost communication with the server. Verify the machine is running and has a healthy network connection.',
  ],
};
export const logs: Record<number, string> = {
  2010: [
    '##[group]Run mise run test',
    'mise run test',
    '##[endgroup]',
    '[test] $ pnpm exec vitest run',
    ' ✓ src/notes/list.test.ts (12 tests) 41ms',
    ' ✗ src/notes/move.test.ts > keeps the topic when a note moves',
    "TypeError: Cannot read properties of undefined (reading 'topic')",
    '    at moveNote (src/notes/move.ts:28:17)',
    '    at Object.<anonymous> (src/notes/move.test.ts:14:5)',
    ' Test Files  1 failed | 11 passed (12)',
    '[test] ERROR task failed',
    '##[error]Process completed with exit code 1.',
  ]
    .map((line) => `2026-11-02T10:00:00.0000000Z ${line}`)
    .join('\n'),
};
