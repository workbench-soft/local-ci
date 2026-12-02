import type { HealingEvent, HealingRepair } from './self-heal-view.ts';

export type RecoveryNotice = {
  repo: string;
  runId: number;
  sha: string;
  at: number;
  status: 'reserved' | 'created' | 'unavailable';
  issue?: number;
};

export type AiProbe = { at: number; status: 'running' | 'passed' | 'failed' };

export function attentionFor(
  events: HealingEvent[],
  notices: RecoveryNotice[],
  repairs: HealingRepair[],
  runs: { repo: string; id: number; headSha?: string }[],
  now: number,
): HealingEvent[] {
  return events.filter(
    (event) =>
      event.kind === 'attention' &&
      event.detail !== 'Automatic recovery failed. See the LocalCI log.' &&
      now - event.at < 48 * 3600_000 &&
      /^[a-f0-9]{40}$/.test(event.sha) &&
      runs.some((run) => run.repo === event.repo && run.id === event.runId && run.headSha === event.sha) &&
      !notices.some((notice) => notice.repo === event.repo && notice.runId === event.runId) &&
      !repairs.some(
        (repair) =>
          repair.repo === event.repo && repair.base === event.sha && ['preparing', 'verifying'].includes(repair.phase),
      ),
  );
}

/** No diagnostics, source text, secrets or untrusted log content enter an issue. */
export function noticeIssue(org: string, event: HealingEvent, assignee?: string) {
  if (!/^[\w.-]+$/.test(org) || !/^[\w.-]+$/.test(event.repo) || !Number.isSafeInteger(event.runId))
    throw new Error('Invalid recovery alert target');
  return {
    title: 'CI recovery exhausted: run ' + event.runId,
    body: [
      'LocalCI exhausted its supported automatic recovery options for this failed main revision.',
      '',
      'Run: https://github.com/' + org + '/' + event.repo + '/actions/runs/' + event.runId,
      'Revision: ' + event.sha,
      '',
      'Open the failed run and the LocalCI recovery history to investigate. No checks were bypassed.',
      '',
      '<!-- local-ci-heal:' + event.runId + ' -->',
    ].join('\n'),
    ...(/^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,38})$/.test(assignee ?? '') ? { assignees: [assignee] } : {}),
  };
}
