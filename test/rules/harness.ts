import path from 'node:path';
import { loadPack } from '../../src/rules/loader.js';
import { createResultTables, runRule, type RuleEnvironment } from '../../src/rules/executor.js';
import type { LoadedRule, RuleResult } from '../../src/rules/schema.js';
import { openDatabase, queryRows } from '../../src/store/duckdb.js';

/** Columns the rules use, per table (lowercase, as the load step creates them). */
const SCHEMA: Record<string, Record<string, string>> = {
  account: { id: 'VARCHAR', name: 'VARCHAR' },
  product2: { id: 'VARCHAR', name: 'VARCHAR', productcode: 'VARCHAR', isactive: 'BOOLEAN' },
  sbqq__productoption__c: {
    id: 'VARCHAR',
    name: 'VARCHAR',
    sbqq__configuredsku__c: 'VARCHAR',
    sbqq__optionalsku__c: 'VARCHAR',
  },
  opportunity: {
    id: 'VARCHAR',
    name: 'VARCHAR',
    accountid: 'VARCHAR',
    iswon: 'BOOLEAN',
    hasopportunitylineitem: 'BOOLEAN',
    amount: 'DOUBLE',
    closedate: 'DATE',
    sbqq__amendedcontract__c: 'VARCHAR',
  },
  sbqq__quote__c: {
    id: 'VARCHAR',
    name: 'VARCHAR',
    sbqq__account__c: 'VARCHAR',
    sbqq__opportunity2__c: 'VARCHAR',
    sbqq__primary__c: 'BOOLEAN',
    sbqq__status__c: 'VARCHAR',
    sbqq__type__c: 'VARCHAR',
    sbqq__mastercontract__c: 'VARCHAR',
    sbqq__lineitemcount__c: 'DOUBLE',
  },
  sbqq__quoteline__c: {
    id: 'VARCHAR',
    name: 'VARCHAR',
    sbqq__quote__c: 'VARCHAR',
    sbqq__product__c: 'VARCHAR',
    sbqq__requiredby__c: 'VARCHAR',
  },
  order: {
    id: 'VARCHAR',
    name: 'VARCHAR',
    ordernumber: 'VARCHAR',
    accountid: 'VARCHAR',
    status: 'VARCHAR',
    effectivedate: 'DATE',
    contractid: 'VARCHAR',
  },
  orderitem: { id: 'VARCHAR', orderid: 'VARCHAR' },
  contract: {
    id: 'VARCHAR',
    name: 'VARCHAR',
    contractnumber: 'VARCHAR',
    accountid: 'VARCHAR',
    status: 'VARCHAR',
    startdate: 'DATE',
    enddate: 'DATE',
    sbqq__evergreen__c: 'BOOLEAN',
  },
  sbqq__subscription__c: {
    id: 'VARCHAR',
    name: 'VARCHAR',
    sbqq__account__c: 'VARCHAR',
    sbqq__contract__c: 'VARCHAR',
    sbqq__product__c: 'VARCHAR',
    sbqq__quantity__c: 'DOUBLE',
    sbqq__startdate__c: 'DATE',
    sbqq__enddate__c: 'DATE',
    sbqq__revisedsubscription__c: 'VARCHAR',
  },
  asset: {
    id: 'VARCHAR',
    name: 'VARCHAR',
    accountid: 'VARCHAR',
    product2id: 'VARCHAR',
    quantity: 'DOUBLE',
    sbqq__revisedasset__c: 'VARCHAR',
    sbqq__orderproduct__c: 'VARCHAR',
  },
};

export type Row = Record<string, string | number | boolean | null>;
export type Fixture = Partial<Record<keyof typeof SCHEMA, Row[]>>;

/** Every org feature on, every object and field present. */
export const fullEnvironment: RuleEnvironment = {
  hasObject: () => true,
  fieldProblem: () => null,
  hasFeature: () => true,
};

const literal = (value: Row[string] | undefined) =>
  value === null || value === undefined
    ? 'NULL'
    : typeof value === 'string'
      ? `'${value.replace(/'/g, "''")}'`
      : String(value);

let packCache: LoadedRule[] | undefined;
export async function basicRule(id: string): Promise<LoadedRule> {
  packCache ??= (await loadPack(path.resolve('rules'), 'basic-correctness')).rules;
  const rule = packCache.find((r) => r.id === id);
  if (!rule) throw new Error(`No rule ${id}`);
  return rule;
}

/**
 * Runs one rule against synthetic rows (every table exists, empty unless given; rows are in
 * the window unless they set _in_window: false). Returns the result and failing record ids.
 */
export async function runOnFixture(rule: LoadedRule, fixture: Fixture) {
  const db = await openDatabase(':memory:');
  try {
    for (const [table, columns] of Object.entries(SCHEMA)) {
      const defs = Object.entries({ ...columns, _in_window: 'BOOLEAN' })
        .map(([c, t]) => `"${c}" ${t}`)
        .join(', ');
      await db.conn.run(`CREATE TABLE "${table}" (${defs})`);
      for (const row of fixture[table] ?? []) {
        const full: Row = { _in_window: true, ...row };
        const unknown = Object.keys(full).filter((c) => c !== '_in_window' && !(c in columns));
        if (unknown.length) throw new Error(`${table} has no columns ${unknown.join(', ')}`);
        const cols = Object.keys(full);
        await db.conn.run(
          `INSERT INTO "${table}" (${cols.map((c) => `"${c}"`).join(', ')}) ` +
            `VALUES (${cols.map((c) => literal(full[c])).join(', ')})`,
        );
      }
    }
    await createResultTables(db.conn);
    const result: RuleResult = await runRule(db.conn, rule, fullEnvironment, {
      runId: 'test',
      timeoutSec: 30,
      maxStoredFailures: 1000,
    });
    const failures = await queryRows<{ record_id: string; detail: string }>(
      db.conn,
      'SELECT record_id, CAST(detail AS VARCHAR) AS detail FROM rule_failure ORDER BY record_id',
    );
    return {
      result,
      failingIds: failures.map((f) => f.record_id),
      details: failures.map((f) => JSON.parse(f.detail) as Record<string, unknown>),
    };
  } finally {
    db.close();
  }
}
