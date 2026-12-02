import { mkdir } from 'node:fs/promises';
import path from 'node:path';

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
  await mkdir(path.dirname(ctx.paths.auditLog), { recursive: true });
  return ctx;
}
