/** A workflow success alone does not prove that the job which failed actually ran. */
export type ValidationJob = {
  name: string;
  conclusion: string | null;
  steps?: { name: string; conclusion: string | null }[];
};
export type ValidationRequirement = { workflow: number; job: string; steps: string[] };

const failed = (conclusion: string | null) => ['failure', 'timed_out', 'startup_failure'].includes(conclusion ?? '');

export function failedRequirements(workflow: number, jobs: ValidationJob[]): ValidationRequirement[] {
  return jobs
    .filter((job) => failed(job.conclusion))
    .map((job) => ({
      workflow,
      job: job.name,
      steps: [...new Set((job.steps ?? []).filter((step) => failed(step.conclusion)).map((step) => step.name))],
    }));
}

export function mergeRequirements(
  previous: ValidationRequirement[],
  added: ValidationRequirement[],
): ValidationRequirement[] {
  const result = previous.map((item) => ({ ...item, steps: [...item.steps] }));
  for (const item of added) {
    const existing = result.find((other) => other.workflow === item.workflow && other.job === item.job);
    if (existing) existing.steps = [...new Set([...existing.steps, ...item.steps])];
    else result.push({ ...item, steps: [...item.steps] });
  }
  return result;
}

export function missingValidation(requirements: ValidationRequirement[], jobs: ValidationJob[]): string[] {
  return requirements.flatMap((requirement) => {
    const matches = jobs.filter((job) => job.name === requirement.job);
    if (!matches.length || matches.some((job) => job.conclusion !== 'success')) return [requirement.job];
    return requirement.steps
      .filter((step) =>
        matches.some(
          (job) => !job.steps?.some((candidate) => candidate.name === step && candidate.conclusion === 'success'),
        ),
      )
      .map((step) => requirement.job + ' / ' + step);
  });
}

export function substantiveValidation(jobs: ValidationJob[]): boolean {
  return jobs.some(
    (job) =>
      job.conclusion === 'success' &&
      job.steps?.some(
        (step) =>
          step.conclusion === 'success' &&
          /\b(?:tests?|typecheck|type-check|build|compile|assemble|export|vitest|pytest|tsc)\b/i.test(step.name) &&
          !/\b(?:setup|set up|install|restore|download|upload|cache|checkout|post run|prepare|configure|show|collect)\b/i.test(
            step.name,
          ),
      ),
  );
}
