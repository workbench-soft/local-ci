import type { RunHistory } from './run-history-file.ts';
import { kindNames } from './runner-kind.ts';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nullableString(value: unknown): boolean {
  return value === null || typeof value === 'string';
}

function positiveInteger(value: unknown): boolean {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function validJobs(value: unknown): boolean {
  return (
    record(value) &&
    Array.isArray(value.kinds) &&
    value.kinds.every((kind: unknown) => typeof kind === 'string' && Object.hasOwn(kindNames, kind)) &&
    ['failedJob', 'failedStep', 'failedUrl'].every((key) => nullableString(value[key])) &&
    (value.waitMs === null || (typeof value.waitMs === 'number' && Number.isFinite(value.waitMs) && value.waitMs >= 0))
  );
}

function validRun(value: unknown): boolean {
  return (
    record(value) &&
    positiveInteger(value.id) &&
    positiveInteger(value.attempt) &&
    ['repo', 'workflow', 'branch', 'event', 'createdAt', 'endedAt', 'url'].every((key) => typeof value[key] === 'string') &&
    nullableString(value.conclusion) &&
    nullableString(value.startedAt) &&
    (value.jobs === undefined || validJobs(value.jobs))
  );
}

export function validRunHistory(value: unknown): value is RunHistory {
  return (
    record(value) &&
    (value.backfilledAt === null || (typeof value.backfilledAt === 'string' && Number.isFinite(Date.parse(value.backfilledAt)))) &&
    Array.isArray(value.runs) &&
    value.runs.every(validRun)
  );
}
