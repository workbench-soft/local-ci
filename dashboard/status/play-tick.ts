import { callGitHub } from './org-status.ts';
import { orgName } from './settings.ts';

// GitHub fires the workspace cron hours late, so this PC starts the nightly Play bundles.
const tickMs = 15 * 60_000;
const firstTickMs = 60_000;
const path = `/repos/${orgName}/workspace/actions/workflows/store-release.yml/dispatches`;

/** True from 19:00 to 08:59 in Sydney, the hours scripts/play-dispatch.ts of workspace works in. */
export function isPlayNight(at: Date): boolean {
  const hour = Number(
    new Intl.DateTimeFormat('en-AU', { timeZone: 'Australia/Sydney', hour: '2-digit', hourCycle: 'h23' }).format(at),
  );
  return hour >= 19 || hour < 9;
}

let started = false;

/** The production server alone starts the bundles job every 15 minutes at night. */
export function startPlayTick(): void {
  if (started || process.env.PLAY_TICK === 'off') return;
  started = true;
  setTimeout(() => {
    void playTick();
    setInterval(() => void playTick(), tickMs).unref();
  }, firstTickMs).unref();
}

async function playTick(): Promise<void> {
  const now = new Date();
  if (!isPlayNight(now)) {
    console.log(`${now.toISOString()} Play tick: day in Sydney, no bundles started.`);
    return;
  }
  try {
    await callGitHub(path, 'POST', {}, { ref: 'main', inputs: { job: 'bundles' } });
    console.log(`${now.toISOString()} Play tick: started the bundles job of workspace Store release.`);
  } catch (error) {
    console.error(`${now.toISOString()} Play tick failed, next try in 15 min: ${error}`);
  }
}
