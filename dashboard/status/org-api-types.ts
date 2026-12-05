import type { OrgRunner } from './org-types.ts';

export type ApiRunner = Omit<OrgRunner, 'labels'> & { labels: { name: string }[] };

export type ApiRun = {
  workflow_id: number;
  id: number;
  name: string;
  display_title: string;
  head_branch: string;
  head_sha?: string;
  head_repository?: { full_name?: string };
  event: string;
  status: string;
  conclusion: string | null;
  created_at: string;
  run_started_at?: string;
  /** A rerun keeps the run id and counts up from 1. */
  run_attempt?: number;
  updated_at: string;
  html_url: string;
  pull_requests?: { number: number; head?: { repo?: { full_name?: string } } }[];
};

export type ApiJob = {
  id: number;
  name: string;
  status: string;
  conclusion: string | null;
  runner_name: string | null;
  labels: string[];
  started_at: string | null;
  completed_at: string | null;
  html_url: string;
  steps?: {
    name: string;
    number?: number;
    status: string;
    conclusion: string | null;
    started_at?: string | null;
    completed_at?: string | null;
  }[];
};
export type PreviousRun = {
  id: number;
  run_attempt?: number;
  conclusion: string | null;
  created_at: string;
  updated_at: string;
};
