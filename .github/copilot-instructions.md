# Workbench Soft — main-first delivery

- **Design system:** The agent MUST follow the design-system instructions in `AGENTS.md` before changing UI.
- **Context:** Read `AGENTS.md` when present and shared organization instructions.
- **Merge now:** Open a PR for coherent changes and MUST immediately request an expected-SHA-guarded merge into `main`. MUST NOT wait for optional PR CI, advisory reviews, or browser/device acceptance.
- **Safety:** Never bypass GitHub-enforced required checks, required reviews, branch protection or security rules; report the exact blocker if merge is rejected.
- **Verify afterward:** After merge, inspect main CI, AutoHeal, build, accessibility, real behavior and release; promptly merge fixes for failures.
- **Publication:** Mandatory security, signing and production release gates remain binding. Never claim completion or deployment without evidence.
