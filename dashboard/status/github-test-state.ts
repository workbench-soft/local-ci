import { budgetStore } from './github-budget.ts';

/** Test fixtures share module singletons within a file, but not a quota hour or cooldown. */
export function resetGitHubTestState(): void {
  const budget = budgetStore();
  budget.quota = null;
  budget.paid.clear();
  delete budget.hour;
  delete budget.share;
  delete (globalThis as Record<symbol, unknown>)[Symbol.for('local-ci.github-throttle')];
}
