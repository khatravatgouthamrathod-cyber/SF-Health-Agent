import { createResultTables, runRule, type RuleEnvironment } from '../../src/rules/executor.js';
import type { LoadedRule } from '../../src/rules/schema.js';
import { openDatabase } from '../../src/store/duckdb.js';

/** Runs a rule against an empty database under the given environment (for skip checks). */
export async function executorEnvRun(rule: LoadedRule, env: RuleEnvironment) {
  const db = await openDatabase(':memory:');
  try {
    await createResultTables(db.conn);
    return await runRule(db.conn, rule, env, {
      runId: 'test',
      timeoutSec: 10,
      maxStoredFailures: 10,
    });
  } finally {
    db.close();
  }
}
