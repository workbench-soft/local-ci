export type Target = { repo: string; id: number; workflow: string };
export type Phase = 'preparing' | 'watching' | 'memory' | 'busySlot' | 'listening' | 'workerError';
type Snapshot = { id: number; labels?: string[]; active: boolean };
export type Driver = {
  releaseRun: (repo: string, workflow: string) => Promise<Snapshot | undefined>;
  startWorker: (repo: string, workflow: string, id: number) => Promise<'memory' | 'busy' | 'ready' | 'empty' | 'error'>;
};
type Ticket = Target & { phase: Phase; expires: number };
type Pause = (ms: number) => Promise<void>;
export function priorityWatch(pause: Pause, changed: (id: number) => void) {
  let selected: Ticket | undefined;
  let order = 0;
  function current() {
    if (selected && Date.now() >= selected.expires) selected = undefined;
    return selected ? { ...selected } : null;
  }
  function withdraw(repo: string, id: number) {
    if (selected?.id !== id || selected.repo !== repo) return 'staleRun';
    order++;
    selected = undefined;
    return 'withdrawn';
  }
  async function select(target: Target, driver: Driver) {
    const { repo, workflow, id } = target;
    if (current()?.id === id && selected?.repo === repo && selected.phase !== 'workerError') return selected.phase;
    const request = ++order;
    const first = await driver.releaseRun(repo, workflow);
    if (request !== order || first?.id !== id) return 'staleRun';
    if (!first.labels) return 'unsupported';
    const ticket: Ticket = { ...target, phase: 'preparing', expires: Date.now() + 2 * 60 * 60 * 1000 };
    selected = ticket;
    async function follow(run: Snapshot | undefined) {
      while (selected === ticket && Date.now() < ticket.expires && run?.id === id) {
        try {
          if (run.labels) {
            ticket.phase = 'preparing';
            const worker = await driver.startWorker(repo, workflow, id);
            if (selected !== ticket) return;
            if (worker === 'error') {
              ticket.phase = 'workerError';
              return;
            }
            ticket.phase =
              worker === 'busy'
                ? 'busySlot'
                : worker === 'ready'
                  ? 'listening'
                  : worker === 'memory'
                    ? 'memory'
                    : 'watching';
          } else ticket.phase = 'watching';
          if (ticket.phase === 'listening') changed(id);
          await pause(run.labels ? 8000 : 20000);
          if (selected !== ticket) return;
          run = await driver.releaseRun(repo, workflow);
        } catch {
          ticket.phase = 'workerError';
          return;
        }
      }
      if (selected === ticket) {
        selected = undefined;
        changed(id);
      }
    }
    void follow(first);
    return ticket.phase;
  }
  return { select, current, withdraw };
}
