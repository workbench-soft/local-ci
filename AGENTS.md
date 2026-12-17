# Agent rules

## Design system

- The agent MUST read the [vendored design guide](dashboard/design/vendor/wbs/DESIGN.md)
  and the [canonical source](https://github.com/workbench-soft/agent-skills-private/blob/main/DESIGN.md) before changing the dashboard UI.
- The agent MUST load the [design-tools skill](https://github.com/workbench-soft/agent-skills-private/blob/main/skills/design-tools/SKILL.md) before running a design command.
- The agent MUST run `mise run design-check` after a UI change, and
  `mise run design-sync -- <source> <approved-sha>` to move the snapshot.
  Files under `dashboard/design/vendor/wbs/` MUST stay as the sync wrote them.

## Skills

Repo skills MUST sit in `.agents/skills/`, a folder each, where Codex reads them. `.claude/skills` MUST link to that folder for Claude Code and Copilot.
On Windows, `git config --global core.symlinks true` MUST run before the clone. Otherwise the link checks out as a text file.

- **`fix-stuck-ci`** you SHOULD load it to list the runners and the waiting runs across the org, then unstick them.

## Work folder clean

`runner/clean-work.ps1` and `windows/clean-ci.ps1`, which `CLEAN-CI.cmd` starts, clean what the runners leave on disk. They MUST stay in step with `runner/install.ps1`.

- **Keep in step** a change to the work root, `RUNNER_WORK_ROOT`, the org, the runner folders, the task names or the folders a runner keeps in its work folder MUST update both clean scripts in the same PR.
- **New leftovers** a new place where jobs leave big files, such as a cache or a build output outside the checkout, MUST get its clean rule in `runner/clean-work.ps1` or a reason in `specs/ci-runner.md` why it stays.
- **Oracle** `runner/clean-work.sh` cleans the Oracle runners, and `runner/oracle.sh` installs it. A change to their folders or caches MUST update it, and `dashboard/status/clean-work-sh.test.ts` MUST pass on Linux.
- **Test** `dashboard/status/clean-sync.test.ts` MUST pass. A new setting the clean scripts share with `runner/install.ps1` SHOULD get its check there.
