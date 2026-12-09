// The limits are per dashboard process, including conditional GETs and failed sends.
export const readPointsPerMinute = 80;
export const totalPointsPerMinute = 100;
export const maxInFlight = 4;
const minuteMs = 60_000;
export type BlockReason = 'hourly budget' | 'minute budget' | 'rate-limit cooldown' | 'queue timeout';

type Start = { at: number; points: number };
type Waiter = (accepted: boolean) => void;
export class GitHubThrottle {
  private active = 0;
  private reads: Waiter[] = [];
  private writes: Waiter[] = [];
  private starts: Start[] = [];
  private until = 0;
  private counts = { reads: 0, writes: 0, blocked: 0, throttles: 0, peak: 0 };

  get inFlight(): number {
    return this.active;
  }

  /** Queue behind active requests; reserve the next available slot for a waiting write first. */
  async run<T>(write: boolean, action: () => Promise<T>, waitMs = 20_000): Promise<T | undefined> {
    if (this.active < maxInFlight) this.active++;
    else if (!(await this.wait(write, waitMs))) {
      this.refuse('queue timeout');
      return;
    }
    try {
      return await action();
    } finally {
      const next = this.writes.shift() ?? this.reads.shift();
      if (next) next(true);
      else this.active--;
    }
  }

  private wait(write: boolean, waitMs: number): Promise<boolean> {
    const queue = write ? this.writes : this.reads;
    return new Promise((resolve) => {
      const waiter: Waiter = (accepted) => {
        clearTimeout(timer);
        resolve(accepted);
      };
      const timer = setTimeout(() => {
        const index = queue.indexOf(waiter);
        if (index >= 0) queue.splice(index, 1);
        waiter(false);
      }, waitMs);
      queue.push(waiter);
    });
  }

  refuse(reason: BlockReason): BlockReason {
    this.counts.blocked++;
    return reason;
  }

  /** Call immediately before fetch, after awaiting authentication and the concurrency slot. */
  reserve(write: boolean, now = Date.now()): BlockReason | undefined {
    if (now < this.until) return this.refuse('rate-limit cooldown');
    this.starts = this.starts.filter(({ at }) => at + minuteMs > now);
    const points = write ? 5 : 1;
    const spent = this.starts.reduce((sum, start) => sum + start.points, 0);
    if (spent + points > (write ? totalPointsPerMinute : readPointsPerMinute)) {
      return this.refuse('minute budget');
    }
    this.starts.push({ at: now, points });
    this.counts[write ? 'writes' : 'reads']++;
    this.counts.peak = Math.max(this.counts.peak, this.active);
    return undefined;
  }

  coolDown(until: number): void {
    this.until = Math.max(this.until, until);
    this.counts.throttles++;
  }

  /** Counts real dispatch attempts, not the primary quota charge reported by GitHub. */
  trafficLine(): string {
    const { reads, writes, blocked, throttles, peak } = this.counts;
    this.counts = { reads: 0, writes: 0, blocked: 0, throttles: 0, peak: 0 };
    return `GitHub HTTP starts: ${reads + writes} (${reads} reads, ${writes} writes); ${blocked} held, ${throttles} throttled, peak slots ${peak}`;
  }
}

export function githubThrottle(): GitHubThrottle {
  // The page, route handlers and instrumentation share the same gate in a Node process.
  return ((globalThis as Record<symbol, GitHubThrottle | undefined>)[Symbol.for('local-ci.github-throttle')] ??=
    new GitHubThrottle());
}
