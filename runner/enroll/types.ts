export type Platform = "osx" | "win";
export type Architecture = "x64" | "arm64";
export interface Machine {
  platform: Platform;
  arch: Architecture;
  machineName: string;
  root: string;
  work: string;
  source: string;
  tier: 'lite' | 'full';
}
export interface Enrollment {
  id: string;
  secret: string;
  token: string;
  login: string;
  runnerName: string;
  runnerGroup: string;
  expiresAt: string;
}
export interface Registration {
  agentId: number;
  agentName: string;
  gitHubUrl: string;
}
export interface RunnerAsset {
  name: string;
  url: string;
  sha256: string;
  version: string;
}
export const ORGANIZATION = "workbench-soft";
export const BROKER = "https://runners.workbench-soft.com";
export const SOURCE = "https://github.com/workbench-soft/local-ci";
