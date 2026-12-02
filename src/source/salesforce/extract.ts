import { existsSync } from 'node:fs';
import { appendFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Connection } from '@salesforce/core';
import { mapLimit } from '../../core/map-limit.js';
import type { Plan } from '../../core/plan.js';
import type { RunManifest } from '../../core/run-context.js';
import { csvToParquet, ident, openDatabase, queryRows, sqlString } from '../../store/duckdb.js';
import { missingParentsFile, parentsFile, rawFile } from '../../store/load.js';
import type { SfApi } from './api.js';
import { BulkQueryClient } from './bulk.js';
import type { OrgProfile } from './discover.js';

const ID_CHUNK = 200;
const MAX_PARENT_ROUNDS = 5;

export interface ExtractOptions {
  conn: Connection;
  api: SfApi;
  plan: Plan;
  profile: OrgProfile;
  rawDir: string;
  auditFile: string;
  concurrency: number;
  manifest: RunManifest;
  saveManifest: () => Promise<void>;
}

/** Exact in-window count via SOQL COUNT() with the same filter as the extraction query. */
function countWindow(options: ExtractOptions, object: string) {
  const o = options.plan.objects[object]!;
  return options.api.count(`SELECT COUNT() FROM ${object}${o.where ? ` WHERE ${o.where}` : ''}`);
}

/**
 * Extracts one object with Bulk API 2.0, reusing a job id saved by an earlier attempt.
 * The object is counted just before its job starts and again after download, so records
 * created or deleted in the org meanwhile are told apart from real extraction gaps.
 */
async function extractObject(options: ExtractOptions, bulk: BulkQueryClient, object: string) {
  const { plan, rawDir, manifest } = options;
  const parquet = rawFile(rawDir, object);
  if (existsSync(parquet)) {
    console.log(`${object}: already extracted, skipping`);
    return;
  }

  let jobId = manifest.bulkJobs[object];
  if (jobId) {
    const job = await bulk.getJob(jobId).catch(() => null);
    if (!job || job.state === 'Failed' || job.state === 'Aborted') {
      console.log(`${object}: earlier bulk job ${jobId} unusable, starting a new one`);
      jobId = undefined;
    } else {
      console.log(`${object}: resuming bulk job ${jobId} (${job.state})`);
    }
  }
  if (!jobId) {
    const expected = await countWindow(options, object);
    jobId = (await bulk.createJob(plan.objects[object]!.soql)).id;
    manifest.bulkJobs[object] = jobId;
    manifest.counts[object] = { expected };
    await options.saveManifest();
    console.log(`${object}: bulk job ${jobId} started`);
  }

  await bulk.waitForJob(jobId, object);
  const csv = path.join(rawDir, `${object}.csv`);
  const rows = await bulk.downloadResults(jobId, csv);
  const db = await openDatabase(':memory:');
  try {
    await csvToParquet(db.conn, csv, parquet);
  } finally {
    db.close();
  }
  await rm(csv, { force: true });
  manifest.counts[object] = {
    ...manifest.counts[object],
    extracted: rows,
    expectedAfter: await countWindow(options, object),
  };
  await options.saveManifest();
  console.log(`${object}: ${rows.toLocaleString()} rows extracted`);
}

/**
 * Row count check (M3): extracted rows must match SOQL COUNT() with the same filter. When the
 * org changed during extraction, any count between the before and after counts is correct.
 */
export function countCheck(c: { expected?: number; expectedAfter?: number; extracted?: number }) {
  if (c.extracted === undefined || c.expected === undefined) return 'unknown';
  if (c.extracted === c.expected) return 'ok';
  const after = c.expectedAfter ?? c.expected;
  const [low, high] = [Math.min(c.expected, after), Math.max(c.expected, after)];
  return c.extracted >= low && c.extracted <= high ? 'org changed during extraction' : 'mismatch';
}

/** Lookups from extracted fields to in-scope objects, resolved by record Id prefix. */
function lookupFields(plan: Plan, profile: OrgProfile) {
  const prefixToObject = new Map<string, string>();
  for (const name of Object.keys(plan.objects)) {
    const prefix = profile.objects[name]?.keyPrefix;
    if (prefix) prefixToObject.set(prefix, name);
  }
  const lookups: { object: string; field: string }[] = [];
  for (const o of Object.values(plan.objects)) {
    for (const field of o.fields) {
      const f = profile.objects[o.object]!.fields[field]!;
      if (f.type === 'reference' && f.referenceTo.some((t) => plan.objects[t])) {
        lookups.push({ object: o.object, field });
      }
    }
  }
  return { prefixToObject, lookups };
}

function csvValue(value: unknown, sfType: string): string {
  if (value === null || value === undefined) return '';
  let text = typeof value === 'string' ? value : String(value);
  if (sfType === 'datetime') text = text.replace(/\+0000$/, 'Z'); // REST: ...000+0000
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Missing-parent fill (Â§7): fetches records that in-scope records point to but that were not
 * extracted, repeating until nothing new turns up. Ids that still can't be found are orphans,
 * written to raw/_missing_parent.parquet for the referential-integrity rules.
 */
async function fillMissingParents(options: ExtractOptions) {
  const { api, plan, profile, rawDir } = options;
  const { prefixToObject, lookups } = lookupFields(plan, profile);
  const attempted = new Set<string>();
  // Start clean so a resumed run never appends duplicate parent rows.
  for (const object of Object.keys(plan.objects)) {
    await rm(path.join(rawDir, `${object}.parents.csv`), { force: true });
    await rm(parentsFile(rawDir, object), { force: true });
  }
  const prefixList = [...prefixToObject.keys()].map(sqlString).join(', ');
  const database = await openDatabase(':memory:');
  const db = database.conn;

  const sourceOf = (object: string) => {
    const files = [rawFile(rawDir, object), parentsFile(rawDir, object)].filter((f) =>
      existsSync(f),
    );
    return `read_parquet([${files.map(sqlString).join(', ')}])`;
  };
  const refsSql = () =>
    lookups
      .map(
        ({ object, field }) =>
          `SELECT ${sqlString(object)} AS source_object, ${sqlString(field)} AS source_field, ` +
          `Id AS source_record_id, ${ident(field)} AS missing_id FROM ${sourceOf(object)} ` +
          `WHERE ${ident(field)} IS NOT NULL`,
      )
      .join(' UNION ALL ');
  const knownSql = () =>
    Object.keys(plan.objects)
      .map((o) => `SELECT Id FROM ${sourceOf(o)}`)
      .join(' UNION ALL ');

  try {
    for (let round = 1; round <= MAX_PARENT_ROUNDS && lookups.length; round++) {
      const missing = await queryRows<{ missing_id: string }>(
        db,
        `SELECT DISTINCT missing_id FROM (${refsSql()}) r ` +
          `WHERE missing_id NOT IN (SELECT Id FROM (${knownSql()}))`,
      );
      const byObject = new Map<string, string[]>();
      for (const { missing_id: id } of missing) {
        const object = prefixToObject.get(id.slice(0, 3));
        if (!object || attempted.has(id)) continue;
        attempted.add(id);
        byObject.set(object, [...(byObject.get(object) ?? []), id]);
      }
      if (byObject.size === 0) break;

      const total = [...byObject.values()].reduce((n, ids) => n + ids.length, 0);
      console.log(
        `Missing parents, round ${round}: fetching ${total} records ` +
          `(${[...byObject].map(([o, ids]) => `${o} ${ids.length}`).join(', ')})`,
      );
      for (const [object, ids] of byObject) {
        const objectPlan = plan.objects[object]!;
        const fields = profile.objects[object]!.fields;
        const csv = path.join(rawDir, `${object}.parents.csv`);
        if (!existsSync(csv)) await writeFile(csv, objectPlan.fields.join(',') + '\n', 'utf8');
        for (let i = 0; i < ids.length; i += ID_CHUNK) {
          const chunk = ids.slice(i, i + ID_CHUNK);
          const records = await api.query<Record<string, unknown>>(
            `SELECT ${objectPlan.fields.join(', ')} FROM ${object} ` +
              `WHERE Id IN (${chunk.map((id) => `'${id}'`).join(', ')})`,
          );
          const lines = records.map((r) =>
            objectPlan.fields.map((f) => csvValue(r[f], fields[f]!.type)).join(','),
          );
          if (lines.length) await appendFile(csv, lines.join('\n') + '\n', 'utf8');
        }
        await csvToParquet(db, csv, parentsFile(rawDir, object));
      }
    }

    const orphanFile = missingParentsFile(rawDir);
    await rm(orphanFile, { force: true });
    if (lookups.length) {
      await db.run(
        `COPY (SELECT * FROM (${refsSql()}) r ` +
          `WHERE missing_id NOT IN (SELECT Id FROM (${knownSql()})) ` +
          `AND substr(missing_id, 1, 3) IN (${prefixList}) ` +
          `ORDER BY source_object, source_field, missing_id) TO ${sqlString(orphanFile)} (FORMAT parquet)`,
      );
    }
    const summary = await queryRows<{ source_object: string; source_field: string; n: bigint }>(
      db,
      existsSync(orphanFile)
        ? `SELECT source_object, source_field, count(*) AS n FROM read_parquet(${sqlString(orphanFile)}) ` +
            `GROUP BY ALL ORDER BY n DESC`
        : 'SELECT NULL AS source_object, NULL AS source_field, 0 AS n WHERE false',
    );
    return Object.fromEntries(
      summary.map((s) => [`${s.source_object}.${s.source_field}`, Number(s.n)]),
    );
  } finally {
    database.close();
  }
}

/** Extract step (ARCHITECTURE.md Â§6.3 and Â§7). Resumable: finished objects are skipped. */
export async function extract(options: ExtractOptions) {
  const bulk = new BulkQueryClient(options.conn, options.auditFile);
  await mapLimit(Object.keys(options.plan.objects), options.concurrency, (object) =>
    extractObject(options, bulk, object),
  );

  console.log('Filling in missing parent records...');
  options.manifest.missingParents = await fillMissingParents(options);
  await options.saveManifest();
}
