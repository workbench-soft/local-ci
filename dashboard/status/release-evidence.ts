import { releaseWorkflow } from './workflow-names.ts';

type Step = { name: string; conclusion: string | null };
type Job = { conclusion: string | null; steps?: Step[] };
type EvidenceRun = {
  id: number;
  repo: string;
  workflow: string;
  workflowId: number;
  branch: string;
  headSha?: string;
  event: string;
  conclusion: string | null;
  createdAt: string;
  jobs?: { publicationSucceeded?: boolean }[];
};

/** Setup, cache lookups and artifact reports are not evidence of a published application. */
export function publicationSucceeded(job: Job): boolean {
  if (job.conclusion !== 'success') return false;
  return (job.steps ?? []).some((step) => {
    if (step.conclusion !== 'success') return false;
    const name = step.name.replace(/^Run\s+/i, '');
    if (/^(?:post\b|check\b|find\b|look up\b|wait\b)/i.test(name)) return false;
    if (/\b(?:dry[- ]?run|preview|mock|simulate|cache|artifacts?|reports?|screenshots?)\b/i.test(name)) return false;
    if (/(?:^|\s)--?(?:help|version|h|v)(?:[=\s]|$)/i.test(name)) return false;
    return (
      /^recheck checks and publish the release$/i.test(name) ||
      /^(?:tag the commit and )?publish (?:the |a )?(?:github )?release$/i.test(name) ||
      /^(?:deploy|publish) (?:the )?(?:web(?: app)?|site|pages|production)$/i.test(name) ||
      /^(?:send|upload|submit)(?: (?:the )?(?:signed )?(?:bundle|app|build|ipa))? to (?:google play|app store connect|testflight)$/i.test(
        name,
      ) ||
      /^actions\/deploy-pages@[\w./-]+$/i.test(name) ||
      /^(?:(?:pnpm|npm|npx)(?: exec)? )?wrangler(?: pages)? deploy(?:\s|$)/i.test(name)
    );
  });
}

const scope = (run: EvidenceRun) => JSON.stringify([run.repo, run.workflowId, run.branch]);
const failed = (run: EvidenceRun) => ['failure', 'timed_out', 'startup_failure'].includes(run.conclusion ?? '');
const newer = (run: EvidenceRun, old: EvidenceRun) =>
  run.createdAt > old.createdAt || (run.createdAt === old.createdAt && run.id > old.id);

/** A successful no-op wrapper cannot erase a failure or recover a different revision. */
export function releaseEvidence<T extends EvidenceRun>(runs: T[], keepCancelled = false): T[] {
  const failures = new Map<string, T>();
  for (const run of runs) {
    if (!releaseWorkflow(run.workflow) || !failed(run)) continue;
    const old = failures.get(scope(run));
    if (!old || newer(run, old)) failures.set(scope(run), run);
  }
  return runs.filter((run) => {
    if (!releaseWorkflow(run.workflow) || run.event !== 'workflow_run') return true;
    if (run.conclusion === 'skipped') return false;
    // Keep a manual stop for retry policy, but never present it as a repaired build.
    if (run.conclusion === 'cancelled') return keepCancelled;
    if (run.conclusion !== 'success') return true;
    if (!run.jobs?.some((job) => job.publicationSucceeded)) return false;
    const failure = failures.get(scope(run));
    return !failure || (!!run.headSha && run.headSha === failure.headSha);
  });
}
