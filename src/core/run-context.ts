import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export type StepName =
  'connect' | 'discover' | 'plan' | 'extract' | 'load' | 'check' | 'score' | 'report';

export const STEPS: StepName[] = [
  'connect',
  'discover',
  'plan',
  'extract',
  'load',
  'check',
  'score',
  'report',
];

export interface StepStatus {
  status: 'pending' | 'running' | 'done' | 'failed';
  startedAt?: string;
  finishedAt?: string;
  error?: string;
}

/** manifest.json (ARCHITECTURE.md Appendix C). */
export interface RunManifest {
  runId: string;
  client: string;
  orgAlias: string;
  orgId: string;
  startedAt: string;
  finishedAt?: string;
  configSnapshot: unknown;
  packs: { name: string; version: string }[];
  window: { start: string; includeActiveOlder: boolean };
  steps: Record<StepName, StepStatus>;
  /** object -> Bulk API 2.0 job id */
  bulkJobs: Record<string, string>;
  /**
   * expected / expectedAfter: SOQL COUNT() with the window filter just before the bulk job
   * and after download; extracted: rows the window query returned; inWindow/context: rows
   * loaded, after the missing-parent fill.
   */
  counts: Record<
    string,
    {
      expected?: number;
      expectedAfter?: number;
      extracted?: number;
      inWindow?: number;
      context?: number;
    }
  >;
  /** "Object.Field" -> number of references whose parent could not be found. */
  missingParents?: Record<string, number>;
  limits?: { before?: unknown; after?: unknown };
}

export async function readManifest(file: string): Promise<RunManifest> {
  return JSON.parse(await readFile(file, 'utf8')) as RunManifest;
}

export async function writeManifest(file: string, manifest: RunManifest) {
  await writeFile(file, JSON.stringify(manifest, null, 2), 'utf8');
}

export interface RunContext {
  runId: string;
  client: string;
  orgAlias: string;
  dir: string;
  paths: {
    manifest: string;
    orgProfile: string;
    plan: string;
    rawDir: string;
    database: string;
    resultsDir: string;
    reportDir: string;
    runLog: string;
    auditLog: string;
  };
}

/** Run ids are local timestamps, YYYYMMDD-HHmmss. */
export function newRunId(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return (
    `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-` +
    `${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`
  );
}

export function runContextFor(options: {
  client: string;
  orgAlias: string;
  runId: string;
  runsDir?: string;
}): RunContext {
  const runsDir = options.runsDir ?? path.resolve('runs');
  const dir = path.join(runsDir, options.client, options.orgAlias, options.runId);
  return {
    runId: options.runId,
    client: options.client,
    orgAlias: options.orgAlias,
    dir,
    paths: {
      manifest: path.join(dir, 'manifest.json'),
      orgProfile: path.join(dir, 'org_profile.json'),
      plan: path.join(dir, 'plan.json'),
      rawDir: path.join(dir, 'raw'),
      database: path.join(dir, 'health.duckdb'),
      resultsDir: path.join(dir, 'results'),
      reportDir: path.join(dir, 'report'),
      runLog: path.join(dir, 'logs', 'run.log'),
      auditLog: path.join(dir, 'logs', 'audit.jsonl'),
    },
  };
}

/** Creates a new run folder (runs/<client>/<org-alias>/<runId>/) with its logs directory. */
export async function createRunContext(options: {
  client: string;
  orgAlias: string;
  runsDir?: string;
}): Promise<RunContext> {
  const ctx = runContextFor({ ...options, runId: newRunId() });
  await ensureRunDirs(ctx);
  return ctx;
}

export async function ensureRunDirs(ctx: RunContext) {
  for (const dir of [
    path.dirname(ctx.paths.auditLog),
    ctx.paths.rawDir,
    ctx.paths.resultsDir,
    ctx.paths.reportDir,
  ]) {
    await mkdir(dir, { recursive: true });
  }
}
