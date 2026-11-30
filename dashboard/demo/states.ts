// Serves the page once per demo state and takes the pictures of demo/walk.ts for each.
//   node --no-warnings demo/states.ts [out folder]
import { execFileSync, spawn } from 'node:child_process';

const port = process.env.DEMO_PORT ?? '4291';
const out = process.argv[2] ?? 'walk';
const step = (args: string[], env: Record<string, string>) =>
  execFileSync('node', args, { stdio: 'inherit', env: { ...process.env, ...env } });
for (const state of (process.env.DEMO_STATES ?? 'busy,idle,failed,down,empty').split(',')) {
  const server = spawn('pnpm', ['exec', 'next', 'dev', '-H', '127.0.0.1', '-p', port], {
    stdio: 'ignore',
    shell: true,
    env: { ...process.env, NODE_OPTIONS: '--import ./demo/fake-github.ts', DEMO_STATE: state },
  });
  const site = `http://127.0.0.1:${port}/`;
  try {
    for (
      let tries = 0;
      !(await fetch(site).then(
        () => true,
        () => false,
      ));
      tries++
    ) {
      if (tries > 90) throw new Error(`next dev did not start on port ${port}.`);
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    step(['--no-warnings', 'demo/walk.ts'], { DEMO_URL: site, DEMO_OUT: out, DEMO_NAME: state });
  } finally {
    // next runs under pnpm and node, so Windows needs the whole tree stopped.
    if (process.platform === 'win32')
      execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
    else server.kill();
  }
}
