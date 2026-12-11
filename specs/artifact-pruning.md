# Artifact pruning

## One-pager

- **Problem** GitHub Free gives the org 500 MB of artifact storage. On
  2026-12-11 the org held 3.3 GB, mostly Kinetic browser screenshots in
  `workbench-soft.github.io`, and uploads failed main Checks.
- **Fix** each time a run finishes, the status page deletes the artifacts the
  org no longer needs: all of a run that passed, failure evidence older than a
  day, and all but the newest of each name.
- **Where** a loop beside the cancel sweep, on the leader PC only, so no repo
  workflow needs `actions: write` or a step of its own.
- **Limits** a repo gets its pass only when the page sees one of its runs
  finish, so the page has to run. Storage usage on GitHub updates every 6 to
  12 hours after a delete.

## Behaviour

The loop reads the org status every 10 seconds. A finished run it has not
seen before starts a pass over its repo. After a restart, every repo with a
finished run gets a pass, which clears what piled up while the page was off.

A pass lists the repo's artifacts fresh, never from the page's kept answers. Those of a run that passed go at once:
reports, screenshots and job hand-offs serve only while their run goes, and
releases travel through the cache. Those older than 24 hours go too, and an
hourly pass over every repo catches the ones that age with no new run. The
rest are grouped by name. A
40-character commit id in a name counts as the same name, so
`kinetic-benchmark-<sha>` keeps one report. The newest of each group stays.
An artifact of a run still queued or going stays too, since a later job of
that run may download it. Expired artifacts take no storage and are left
alone.

A pass deletes at most 5 artifacts, since a delete costs 5 of the page's 100
GitHub points a minute. A repo with more left stays pending and gets the next
pass 10 seconds later. A call the page holds back for its budget keeps the
repo pending too. A 404 on delete means another PC or the run deleted it
first. Other errors are logged and the next finished run in the repo tries
again.

`PRUNE_ARTIFACTS=off` in `dashboard\.env.local` turns the loop off.

## Log

- **2026-12-11** added. The person asked to keep only the most recent
  artifacts and clear the old ones whenever a new one arrives.
- **2026-12-12** the page held back every delete for its minute budget, so
  the first passes deleted nothing. A held-back repo now stays pending, and a
  pass deletes at most 5.
- **2026-12-12** the person asked to keep only what is strictly needed: a run
  that passed now leaves no artifact, and failure evidence stays 24 hours.
