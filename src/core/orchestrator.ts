import { appendFileSync, existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Connection } from '@salesforce/core';
import { fromConnection } from '../source/salesforce/api.js';
import { checkAuth, ConnectorError, type OrgIdentity } from '../source/salesforce/auth.js';
import { discover, type OrgProfile } from '../source/salesforce/discover.js';
import { extract } from '../source/salesforce/extract.js';
import { limitsBelowFloor, readLimits } from '../source/salesforce/limits.js';
import { environmentFromPlan, planSkippedRules, runRules } from '../rules/executor.js';
import { loadRules, requiredFields } from '../rules/loader.js';
import type { RuleResult } from '../rules/schema.js';
import { openDatabase } from '../store/duckdb.js';
import { loadDatabase } from '../store/load.js';
import { configSchema, loadConfig } from './config.js';
import { buildPlan, type Plan } from './plan.js';
import {
  createRunContext,
  ensureRunDirs,
  readManifest,
  runContextFor,
  STEPS,
  writeManifest,
  type RunManifest,
  type StepName,
} from './run-context.js';

export interface RunOptions {
  orgAlias: string;
  client: string;
  packs?: string[];
  years?: number;
  resumeRunId?: string;
  runsDir?: string;
  configDir?: string;
}

export interface RunOutcome {
  runId: string;
  dir: string;
  manifest: RunManifest;
  /** Empty when the check step had already run (resume); read rule_result instead. */
  ruleResults: RuleResult[];
}

/** Steps implemented so far; the rest arrive with later milestones (ARCHITECTURE.md §19). */
const IMPLEMENTED: StepName[] = ['connect', 'discover', 'plan', 'extract', 'load', 'check'];

/** Copies everything written to stdout/stderr into logs/run.log until the returned stop(). */
function captureConsole(file: string) {
  const out = process.stdout.write.bind(process.stdout);
  const err = process.stderr.write.bind(process.stderr);
  const tee =
    (write: typeof out) =>
    (chunk: string | Uint8Array, ...rest: unknown[]): boolean => {
      appendFileSync(file, chunk);
      return (write as (...args: unknown[]) => boolean)(chunk, ...rest);
    };
  process.stdout.write = tee(out) as typeof process.stdout.write;
  process.stderr.write = tee(err) as typeof process.stderr.write;
  return () => {
    process.stdout.write = out;
    process.stderr.write = err;
  };
}

async function prepareRun(options: RunOptions) {
  if (options.resumeRunId) {
    const ctx = runContextFor({
      client: options.client,
      orgAlias: options.orgAlias,
      runId: options.resumeRunId,
      runsDir: options.runsDir,
    });
    if (!existsSync(ctx.paths.manifest)) {
      throw new Error(`No run to resume at ${ctx.dir}`);
    }
    const manifest = await readManifest(ctx.paths.manifest);
    // A resumed run keeps the configuration it started with.
    const config = configSchema.parse(manifest.configSnapshot);
    const { client } = await loadConfig({ configDir: options.configDir, client: options.client });
    await ensureRunDirs(ctx);
    return { ctx, manifest, config, client };
  }

  const overrides: Record<string, unknown> = {};
  if (options.years) overrides.window = { years: options.years };
  if (options.packs) overrides.packs = options.packs;
  const { config, client } = await loadConfig({
    configDir: options.configDir,
    client: options.client,
    overrides,
  });
  const ctx = await createRunContext({
    client: options.client,
    orgAlias: options.orgAlias,
    runsDir: options.runsDir,
  });
  const manifest: RunManifest = {
    runId: ctx.runId,
    client: options.client,
    orgAlias: options.orgAlias,
    orgId: '',
    startedAt: new Date().toISOString(),
    configSnapshot: config,
    packs: config.packs.map((name) => ({ name, version: 'unversioned' })),
    window: { start: '', includeActiveOlder: config.window.includeActiveOlder },
    steps: Object.fromEntries(STEPS.map((s) => [s, { status: 'pending' }])) as RunManifest['steps'],
    bulkJobs: {},
    counts: {},
  };
  await writeManifest(ctx.paths.manifest, manifest);
  return { ctx, manifest, config, client };
}

/**
 * Runs the health-check pipeline (ARCHITECTURE.md §5). The CLI, Teams bot and DataBridge all
 * call this. Each step's status is kept in manifest.json; a resumed run restarts from the
 * first step that is not done.
 */
export async function runHealthCheck(options: RunOptions): Promise<RunOutcome> {
  const { ctx, manifest, config, client } = await prepareRun(options);
  const save = () => writeManifest(ctx.paths.manifest, manifest);
  const stopCapture = captureConsole(ctx.paths.runLog);

  console.log(
    `${options.resumeRunId ? 'Resuming' : 'Starting'} run ${ctx.runId} for ${options.client} on ${options.orgAlias}`,
  );
  console.log(`Run folder: ${ctx.dir}`);

  const step = async (name: StepName, fn: () => Promise<void>) => {
    const status = manifest.steps[name];
    if (status.status === 'done' && name !== 'connect') {
      console.log(`[${name}] already done`);
      return;
    }
    console.log(`[${name}] running`);
    manifest.steps[name] = { status: 'running', startedAt: new Date().toISOString() };
    await save();
    try {
      await fn();
      manifest.steps[name] = {
        ...manifest.steps[name],
        status: 'done',
        finishedAt: new Date().toISOString(),
      };
      await save();
    } catch (error) {
      manifest.steps[name] = {
        ...manifest.steps[name],
        status: 'failed',
        finishedAt: new Date().toISOString(),
        error: error instanceof Error ? error.message : String(error),
      };
      await save();
      throw error;
    }
  };

  try {
    let conn: Connection | undefined;
    let identity: OrgIdentity | undefined;
    let profile: OrgProfile | undefined;
    let plan: Plan | undefined;

    await step('connect', async () => {
      ({ identity, conn } = await checkAuth(options.orgAlias, config.apiVersion));
      manifest.orgId = identity.orgId;
    });
    const api = fromConnection(conn!, ctx.paths.auditLog);

    await step('discover', async () => {
      profile = await discover(api, identity!);
      await writeFile(ctx.paths.orgProfile, JSON.stringify(profile, null, 2), 'utf8');
    });
    profile ??= JSON.parse(await readFile(ctx.paths.orgProfile, 'utf8')) as OrgProfile;

    const { packs, rules } = await loadRules({
      rulesDir: path.resolve('rules'),
      packs: config.packs,
      client,
    });
    manifest.packs = packs.map((p) => ({ name: p.name, version: p.version }));
    console.log(`Loaded ${rules.length} rules from ${packs.map((p) => p.name).join(', ')}`);

    await step('plan', async () => {
      plan = buildPlan(profile!, config, client, requiredFields(rules));
      plan.skippedRules = planSkippedRules(rules, environmentFromPlan(plan, profile!));
      await writeFile(ctx.paths.plan, JSON.stringify(plan, null, 2), 'utf8');
      for (const s of plan.skippedRules) console.log(`${s.ruleId}: will be skipped (${s.reason})`);
      for (const o of Object.values(plan.objects)) {
        if (o.dropped.length) {
          console.log(
            `${o.object}: not extracting ${o.dropped.map((d) => `${d.field} (${d.reason})`).join(', ')}`,
          );
        }
      }
      for (const s of plan.skippedObjects) console.log(`${s.object}: skipped (${s.reason})`);
    });
    plan ??= JSON.parse(await readFile(ctx.paths.plan, 'utf8')) as Plan;
    manifest.window.start = plan.windowStart;
    await save();

    await step('extract', async () => {
      const before = await readLimits(api);
      manifest.limits = { ...manifest.limits, before };
      const low = limitsBelowFloor(before, config.limits.apiFloorPct);
      if (low.length) {
        throw new ConnectorError(
          `API limits are below the safety floor, so extraction was not started:\n  ${low.join('\n  ')}`,
        );
      }
      await extract({
        conn: conn!,
        api,
        plan: plan!,
        profile: profile!,
        rawDir: ctx.paths.rawDir,
        auditFile: ctx.paths.auditLog,
        concurrency: config.limits.bulkConcurrency,
        manifest,
        saveManifest: save,
      });
      manifest.limits = { ...manifest.limits, after: await readLimits(api) };
    });

    await step('load', async () => {
      const counts = await loadDatabase({
        databaseFile: ctx.paths.database,
        rawDir: ctx.paths.rawDir,
        plan: plan!,
        profile: profile!,
        viewsDir: path.resolve('sql', 'views'),
      });
      for (const [object, c] of Object.entries(counts)) {
        manifest.counts[object] = { ...manifest.counts[object], ...c };
      }
    });

    let ruleResults: RuleResult[] = [];
    await step('check', async () => {
      const db = await openDatabase(ctx.paths.database);
      try {
        ruleResults = await runRules(db.conn, rules, environmentFromPlan(plan!, profile!), {
          runId: ctx.runId,
          timeoutSec: config.limits.ruleTimeoutSec,
          maxStoredFailures: config.limits.maxStoredFailuresPerRule,
        });
      } finally {
        db.close();
      }
      const by = (s: RuleResult['status']) => ruleResults.filter((r) => r.status === s).length;
      console.log(
        `Rules: ${by('passed')} passed, ${by('failed')} failed, ${by('skipped')} skipped, ${by('error')} errors`,
      );
    });

    const pending = STEPS.filter((s) => !IMPLEMENTED.includes(s));
    console.log(`Steps not built yet: ${pending.join(', ')} (milestones M6-M7)`);
    return { runId: ctx.runId, dir: ctx.dir, manifest, ruleResults };
  } finally {
    stopCapture();
  }
}
