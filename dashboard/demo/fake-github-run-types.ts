export const steps = (names: string[], done: number, failed = -1) =>
  names.map((name, i) => ({
    name,
    number: i + 1,
    status: i < done ? 'completed' : i === done ? 'in_progress' : 'queued',
    conclusion: i < done ? (i === failed ? 'failure' : 'success') : null,
  }));
export const checkSteps = [
  'Set up job',
  'Checkout',
  'Set up mise',
  'Install',
  'Lint',
  'Typecheck',
  'Unit tests',
  'Build',
  'Post Checkout',
  'Complete job',
];
export const releaseSteps = [
  'Set up job',
  'Checkout',
  'Set up mise',
  'Install',
  'Version',
  'Build web',
  'Build APK',
  'Sign APK',
  'Publish release',
  'Deploy site',
  'Complete job',
];

export type Run = {
  id: number;
  repo: string;
  name: string;
  title: string;
  status: string;
  conclusion: string | null;
  event: string;
  minutes: number;
  took: number;
  runner: string | null;
  labels: string[];
  done: number;
  failed?: number;
};
export const run = (
  id: number,
  repo: string,
  name: string,
  title: string,
  state: string,
  minutes: number,
  took: number,
  runner: string | null,
  labels: string[],
  done: number,
  failed?: number,
): Run => {
  const [status, conclusion] = state.includes(':') ? (state.split(':') as [string, string]) : [state, null];
  return {
    id,
    repo,
    name,
    title,
    status,
    conclusion,
    // A Release workflow starts from another one, so its runs come as workflow_run.
    event: name === 'Release' ? 'workflow_run' : 'push',
    minutes,
    took,
    runner,
    labels,
    done,
    ...(failed !== undefined && { failed }),
  };
};
export const heavy = ['self-hosted', 'heavy'];
export const local = ['self-hosted', 'local'];
export const cloud = ['blacksmith-2vcpu-ubuntu-2404-x64-4fd2'];
