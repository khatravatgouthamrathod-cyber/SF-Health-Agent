import {
  BOOLEAN,
  DOUBLE,
  INTEGER,
  LIST,
  listValue,
  StatementType,
  VARCHAR,
  type DuckDBType,
  type DuckDBValue,
} from '@duckdb/node-api';
import type { Plan } from '../core/plan.js';
import type { OrgProfile } from '../source/salesforce/discover.js';
import type { DuckDBConnection } from '../store/duckdb.js';
import type { LoadedRule, RuleResult } from './schema.js';

/** What the run has available, used to decide which rules to skip (§9.3). */
export interface RuleEnvironment {
  hasObject(object: string): boolean;
  /** null when the field was extracted; otherwise why it is unavailable. */
  fieldProblem(object: string, field: string): string | null;
  hasFeature(flag: string): boolean;
}

export function environmentFromPlan(plan: Plan, profile: OrgProfile): RuleEnvironment {
  return {
    hasObject: (object) => Boolean(plan.objects[object]),
    fieldProblem(object, field) {
      const o = plan.objects[object];
      if (!o) return `object ${object} not available`;
      if (o.fields.some((f) => f.toLowerCase() === field.toLowerCase())) return null;
      const dropped = o.dropped.find((d) => d.field.toLowerCase() === field.toLowerCase());
      return `field ${object}.${field} ${dropped?.reason ?? 'not extracted'}`;
    },
    hasFeature: (flag) => Boolean((profile.features as unknown as Record<string, boolean>)[flag]),
  };
}

export interface ExecuteOptions {
  runId: string;
  timeoutSec: number;
  maxStoredFailures: number;
}

const FAILURE_COLUMNS = ['account_id', 'detail', 'record_id', 'record_name'];

export async function createResultTables(conn: DuckDBConnection) {
  await conn.run(
    `CREATE TABLE IF NOT EXISTS rule_result (
      run_id VARCHAR, rule_id VARCHAR, pack VARCHAR,
      status VARCHAR, population BIGINT, failed BIGINT, pass_rate DOUBLE,
      skip_reason VARCHAR, error VARCHAR, duration_ms BIGINT, scored BOOLEAN
    )`,
  );
  await conn.run(
    `CREATE TABLE IF NOT EXISTS rule_failure (
      run_id VARCHAR, rule_id VARCHAR, object VARCHAR,
      record_id VARCHAR, record_name VARCHAR, account_id VARCHAR, detail JSON
    )`,
  );
}

function skipReason(rule: LoadedRule, env: RuleEnvironment): string | null {
  if (rule.disabledReason) return rule.disabledReason;
  if (rule.status === 'proposed') return 'proposed rule, not yet approved';
  for (const object of rule.requires.objects) {
    if (!env.hasObject(object)) return `object ${object} not available`;
  }
  for (const qualified of rule.requires.fields) {
    const [object, field] = qualified.split('.') as [string, string];
    const problem = env.fieldProblem(object, field);
    if (problem) return problem;
  }
  for (const flag of rule.requires.features) {
    if (!env.hasFeature(flag)) return `not applicable: ${flag} not used in this org`;
  }
  return null;
}

/** The rules a run will skip, with reasons, for plan.json. */
export function planSkippedRules(rules: LoadedRule[], env: RuleEnvironment) {
  return rules.flatMap((rule) => {
    const reason = skipReason(rule, env);
    return reason ? [{ ruleId: rule.id, reason }] : [];
  });
}

/** Turns rule params into DuckDB values with explicit types. */
function paramValue(name: string, value: unknown): { value: DuckDBValue; type: DuckDBType } {
  if (Array.isArray(value)) {
    if (value.every((v) => typeof v === 'string')) {
      return { value: listValue(value), type: LIST(VARCHAR) };
    }
    if (value.every((v) => typeof v === 'number')) {
      return { value: listValue(value), type: LIST(DOUBLE) };
    }
    throw new Error(`param ${name}: lists must hold only strings or only numbers`);
  }
  if (typeof value === 'string') return { value, type: VARCHAR };
  if (typeof value === 'boolean') return { value, type: BOOLEAN };
  if (typeof value === 'number') {
    return { value, type: Number.isInteger(value) ? INTEGER : DOUBLE };
  }
  throw new Error(`param ${name}: unsupported value ${JSON.stringify(value)}`);
}

const stripSemicolons = (sql: string) => sql.trim().replace(/;+\s*$/, '');

/**
 * Prepares `sql` with the rule's params bound by name ($name), never by concatenation.
 * `extra` holds engine-supplied values such as the run id.
 */
async function prepare(
  conn: DuckDBConnection,
  sql: string,
  params: Record<string, unknown>,
  extra: Record<string, string | number> = {},
) {
  const statement = await conn.prepare(sql);
  const values: Record<string, DuckDBValue> = {};
  const types: Record<string, DuckDBType> = {};
  for (let i = 1; i <= statement.parameterCount; i++) {
    const name = statement.parameterName(i);
    const raw = name in extra ? extra[name] : params[name];
    if (raw === undefined) throw new Error(`no value for parameter $${name}`);
    const { value, type } = paramValue(name, raw);
    values[name] = value;
    types[name] = type;
  }
  if (statement.parameterCount) statement.bind(values, types);
  return statement;
}

/** Checks a rule's SQL is one read-only SELECT with the expected columns. */
async function validateSql(conn: DuckDBConnection, rule: LoadedRule) {
  for (const [label, sql] of [
    ['population', rule.population],
    ['failures', rule.failures],
  ] as const) {
    const statement = await prepare(conn, stripSemicolons(sql), rule.params);
    if (statement.statementType !== StatementType.SELECT) {
      throw new Error(`${label} must be a single SELECT or WITH statement`);
    }
    const columns = Array.from({ length: statement.columnCount }, (_, i) =>
      statement.columnName(i).toLowerCase(),
    );
    if (label === 'population' && !columns.includes('id')) {
      throw new Error('population must return an id column');
    }
    if (label === 'failures' && [...columns].sort().join() !== FAILURE_COLUMNS.join()) {
      throw new Error(
        `failures must return exactly record_id, record_name, account_id, detail (got ${columns.join(', ')})`,
      );
    }
  }
}

async function withTimeout<T>(conn: DuckDBConnection, seconds: number, work: () => Promise<T>) {
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    conn.interrupt();
  }, seconds * 1000);
  try {
    return await work();
  } catch (error) {
    if (timedOut) throw new Error(`timed out after ${seconds} s`, { cause: error });
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/** Runs one rule's population and failure SQL and stores its failures. Never throws. */
export async function runRule(
  conn: DuckDBConnection,
  rule: LoadedRule,
  env: RuleEnvironment,
  options: ExecuteOptions,
): Promise<RuleResult> {
  const started = Date.now();
  const base = { ruleId: rule.id, pack: rule.pack, scored: rule.status === 'approved' };
  const reason = skipReason(rule, env);
  if (reason) {
    return {
      ...base,
      status: 'skipped',
      population: 0,
      failed: 0,
      passRate: null,
      skipReason: reason,
      durationMs: 0,
    };
  }

  const population = stripSemicolons(rule.population);
  const failures = stripSemicolons(rule.failures);
  try {
    return await withTimeout(conn, options.timeoutSec, async () => {
      await validateSql(conn, rule);

      const counts = await prepare(
        conn,
        `SELECT (SELECT count(DISTINCT id) FROM (${population}) p) AS population,
                count(DISTINCT record_id) AS failed,
                count(DISTINCT record_id) FILTER (
                  WHERE record_id NOT IN (SELECT id FROM (${population}) p2)) AS outside
         FROM (${failures}) f`,
        rule.params,
      );
      const [row] = (await counts.runAndReadAll()).getRowObjectsJS() as {
        population: bigint;
        failed: bigint;
        outside: bigint;
      }[];
      const populationCount = Number(row!.population);
      const failed = Number(row!.failed);
      if (Number(row!.outside) > 0) {
        throw new Error(`${row!.outside} failing records are not in the rule's population`);
      }

      const insert = await prepare(
        conn,
        `INSERT INTO rule_failure
         SELECT $_run_id, $_rule_id, $_object, CAST(record_id AS VARCHAR),
                CAST(record_name AS VARCHAR), CAST(account_id AS VARCHAR), CAST(detail AS JSON)
         FROM (${failures}) f LIMIT $_max`,
        rule.params,
        {
          _run_id: options.runId,
          _rule_id: rule.id,
          _object: rule.object,
          _max: options.maxStoredFailures,
        },
      );
      await insert.run();

      return {
        ...base,
        status: failed > 0 ? 'failed' : 'passed',
        population: populationCount,
        failed,
        passRate: populationCount > 0 ? 1 - failed / populationCount : null,
        durationMs: Date.now() - started,
      } satisfies RuleResult;
    });
  } catch (error) {
    // One bad rule never sinks the run (§3.7); drop any failures it stored before erroring.
    const cleanup = await conn.prepare(
      'DELETE FROM rule_failure WHERE run_id = $run AND rule_id = $rule',
    );
    cleanup.bind({ run: options.runId, rule: rule.id });
    await cleanup.run();
    return {
      ...base,
      status: 'error',
      population: 0,
      failed: 0,
      passRate: null,
      error: error instanceof Error ? error.message : String(error),
      durationMs: Date.now() - started,
    };
  }
}

/** Check step (§9.3): runs every rule one after another and records rule_result rows. */
export async function runRules(
  conn: DuckDBConnection,
  rules: LoadedRule[],
  env: RuleEnvironment,
  options: ExecuteOptions,
): Promise<RuleResult[]> {
  await createResultTables(conn);
  for (const table of ['rule_result', 'rule_failure']) {
    const clear = await conn.prepare(`DELETE FROM ${table} WHERE run_id = $run`);
    clear.bind({ run: options.runId });
    await clear.run();
  }

  const results: RuleResult[] = [];
  for (const rule of rules) {
    const result = await runRule(conn, rule, env, options);
    results.push(result);
    const insert = await conn.prepare(
      `INSERT INTO rule_result VALUES ($run, $rule, $pack, $status, $population, $failed,
        $pass_rate, $skip_reason, $error, $duration, $scored)`,
    );
    insert.bind({
      run: options.runId,
      rule: result.ruleId,
      pack: result.pack,
      status: result.status,
      population: result.population,
      failed: result.failed,
      pass_rate: result.passRate,
      skip_reason: result.skipReason ?? null,
      error: result.error ?? null,
      duration: result.durationMs,
      scored: result.scored,
    });
    await insert.run();
    console.log(
      `  ${result.ruleId.padEnd(8)} ${result.status.padEnd(7)}` +
        (result.status === 'failed' || result.status === 'passed'
          ? ` ${result.failed} of ${result.population}`
          : ` ${result.skipReason ?? result.error}`),
    );
  }
  return results;
}
