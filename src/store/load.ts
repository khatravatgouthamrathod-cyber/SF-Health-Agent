import { existsSync } from 'node:fs';
import { readdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import type { Plan } from '../core/plan.js';
import type { OrgProfile } from '../source/salesforce/discover.js';
import { openDatabase, queryRows, sqlString, ident } from './duckdb.js';
import { castColumn } from './type-map.js';

export const rawFile = (rawDir: string, object: string) => path.join(rawDir, `${object}.parquet`);
export const parentsFile = (rawDir: string, object: string) =>
  path.join(rawDir, `${object}.parents.parquet`);
export const missingParentsFile = (rawDir: string) => path.join(rawDir, '_missing_parent.parquet');

/**
 * Load step (ARCHITECTURE.md §8.2): one typed table per object, named after its API name in
 * lowercase, with an `_in_window` flag. Extracted rows are in the window; parents fetched as
 * context are not, except for referenced objects (accounts, contacts) where being referenced by
 * an in-window record is what puts them in scope.
 */
export async function loadDatabase(options: {
  databaseFile: string;
  rawDir: string;
  plan: Plan;
  profile: OrgProfile;
  viewsDir?: string;
}): Promise<Record<string, { extracted: number; inWindow: number; context: number }>> {
  const { plan, profile, rawDir } = options;
  // A fresh database each time keeps the load step repeatable on resume.
  await rm(options.databaseFile, { force: true });
  await rm(`${options.databaseFile}.wal`, { force: true });
  const database = await openDatabase(options.databaseFile);
  const db = database.conn;
  const counts: Record<string, { extracted: number; inWindow: number; context: number }> = {};

  try {
    for (const objectPlan of Object.values(plan.objects)) {
      const fields = profile.objects[objectPlan.object]!.fields;
      const columns = objectPlan.fields.map((f) => castColumn(f, fields[f]!.type)).join(', ');
      const table = ident(objectPlan.object.toLowerCase());
      const main = `read_parquet(${sqlString(rawFile(rawDir, objectPlan.object))})`;
      const parts = [`SELECT ${columns}, true AS _in_window FROM ${main}`];
      const parents = parentsFile(rawDir, objectPlan.object);
      if (existsSync(parents)) {
        const inWindow = objectPlan.window === 'referenced';
        parts.push(
          `SELECT ${columns}, ${inWindow} AS _in_window FROM read_parquet(${sqlString(parents)})`,
        );
      }
      await db.run(`CREATE TABLE ${table} AS ${parts.join(' UNION ALL ')}`);

      const [row] = await queryRows<{ extracted: bigint; in_window: bigint; context: bigint }>(
        db,
        `SELECT (SELECT count(*) FROM ${main}) AS extracted, ` +
          `count(*) FILTER (WHERE _in_window) AS in_window, ` +
          `count(*) FILTER (WHERE NOT _in_window) AS context FROM ${table}`,
      );
      counts[objectPlan.object] = {
        extracted: Number(row?.extracted ?? 0),
        inWindow: Number(row?.in_window ?? 0),
        context: Number(row?.context ?? 0),
      };
      console.log(
        `Loaded ${objectPlan.object}: ${counts[objectPlan.object]!.inWindow} in window, ` +
          `${counts[objectPlan.object]!.context} context`,
      );
    }

    const missing = missingParentsFile(rawDir);
    if (existsSync(missing)) {
      await db.run(
        `CREATE TABLE _missing_parent AS SELECT * FROM read_parquet(${sqlString(missing)})`,
      );
    }

    if (options.viewsDir && existsSync(options.viewsDir)) {
      const files = (await readdir(options.viewsDir)).filter((f) => f.endsWith('.sql')).sort();
      for (const file of files) {
        await db.run(await readFile(path.join(options.viewsDir, file), 'utf8'));
      }
      if (files.length) console.log(`Created ${files.length} helper views`);
    }
  } finally {
    database.close();
  }
  return counts;
}
