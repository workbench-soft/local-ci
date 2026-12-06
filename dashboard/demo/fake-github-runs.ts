import { run, heavy, local, cloud, type Run } from './fake-github-run-types.ts';

export const allRuns: Run[] = [
  // tickalot: the Release run builds on this PC, with run 103 as the usual length.
  run(101, 'tickalot', 'Release', 'feat: sort the weekly shop by aisle', 'in_progress', 7, 0, 'BUILD-PC', heavy, 6),
  run(
    102,
    'tickalot',
    'Checks',
    'feat: sort the weekly shop by aisle',
    'completed:success',
    15,
    6,
    'BUILD-PC-2',
    local,
    10,
  ),
  run(103, 'tickalot', 'Release', 'feat: the weekly shop list', 'completed:success', 130, 12, 'BUILD-PC', heavy, 11),
  // keeppad: Checks failed at Unit tests after the last release.
  run(
    201,
    'keeppad',
    'Checks',
    'fix: keep the topic when a note moves',
    'completed:failure',
    12,
    8,
    cloud[0],
    ['blacksmith-2vcpu-ubuntu-2404'],
    10,
    6,
  ),
  run(202, 'keeppad', 'Release', 'feat: share a note by link', 'completed:success', 52, 11, 'BUILD-PC-3', heavy, 11),
  // servohop: the Release run was cancelled, and the reason sits in the cancel log.
  run(301, 'servohop', 'Release', 'feat: 90 day price chart', 'completed:cancelled', 26, 4, 'BUILD-PC-4', heavy, 4),
  run(302, 'servohop', 'Checks', 'feat: 90 day price chart', 'completed:success', 34, 5, 'BUILD-PC-4', local, 10),
  run(303, 'servohop', 'Release', 'feat: the price chart', 'completed:success', 310, 40, 'BUILD-PC', heavy, 11),
  // memoire: the Release run waits for a heavy runner.
  // pocketbird: the PC turned off while the Release built, so GitHub lost its runner.
  run(701, 'pocketbird', 'Release', 'feat: bird songs offline', 'completed:failure', 64, 9, 'BUILD-PC-2', heavy, 5, 5),
  run(703, 'pocketbird', 'Release', 'feat: the bird list', 'completed:success', 400, 40, 'BUILD-PC', heavy, 11),
  run(401, 'memoire', 'Release', 'feat: word pictures for own words', 'queued', 1, 0, null, heavy, -1),
  run(402, 'memoire', 'Checks', 'feat: word pictures for own words', 'completed:success', 18, 6, 'BUILD-PC', local, 10),
  run(403, 'memoire', 'Release', 'feat: a level test in 2 minutes', 'completed:success', 90, 10, 'BUILD-PC', heavy, 11),
  // tripforge: the Release workflow skipped, so the gate holds it for an open PR.
  run(
    501,
    'tripforge',
    'Checks',
    'feat: cheaper dates in the calendar',
    'completed:success',
    41,
    6,
    'BUILD-PC-3',
    local,
    10,
  ),
  run(502, 'tripforge', 'Release', 'feat: cheaper dates in the calendar', 'completed:skipped', 40, 0, null, heavy, -1),
  run(503, 'tripforge', 'Release', 'feat: spots near the route', 'completed:success', 210, 40, 'BUILD-PC', heavy, 11),
  // spotthecam: a new repo, its first release queued behind its first checks.
  run(
    601,
    'spotthecam',
    'Checks',
    'feat: warn about the next camera',
    'in_progress',
    2,
    0,
    'GitHub Actions 1000000412',
    ['ubuntu-latest'],
    4,
  ),
  run(602, 'spotthecam', 'Release', 'feat: warn about the next camera', 'queued', 1, 0, null, heavy, -1),
  run(603, 'spotthecam', 'Release', 'chore: the first build', 'completed:success', 20, 11, 'BUILD-PC', heavy, 11),
];
