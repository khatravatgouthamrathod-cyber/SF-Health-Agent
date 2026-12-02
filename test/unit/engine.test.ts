import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyOverrides, loadRules, requiredFields } from '../../src/rules/loader.js';
import type { LoadedRule } from '../../src/rules/schema.js';
import { fullEnvironment, runOnFixture } from '../rules/harness.js';
import { executorEnvRun } from './engine-helpers.js';

function rule(overrides: Partial<LoadedRule> = {}): LoadedRule {
  return {
    id: 'TST-01',
    version: 1,
    status: 'approved',
    title: 'Test rule',
    layer: 'Sales',
    object: 'Opportunity',
    severity: 'High',
    category: 'Validity',
    why: 'test',
    requires: { objects: ['Opportunity'], fields: ['Opportunity.IsWon'], features: [] },
    params: {},
    population: 'SELECT id FROM opportunity WHERE _in_window',
    failures:
      "SELECT id AS record_id, name AS record_name, accountid AS account_id, json_object('x', 1) AS detail FROM opportunity WHERE _in_window AND NOT iswon",
    pack: 'test',
    file: 'TST-01.yaml',
    ...overrides,
  };
}

const opportunities = {
  opportunity: [
    { id: 'O1', name: 'Won', iswon: true, amount: 100, closedate: '2024-01-01' },
    { id: 'O2', name: 'Lost', iswon: false, amount: 50, closedate: '2023-01-01' },
  ],
};

describe('rule execution', () => {
  it('counts population and failures and computes the pass rate', async () => {
    const { result, failingIds } = await runOnFixture(rule(), opportunities);
    expect(result).toMatchObject({
      status: 'failed',
      scored: true,
      population: 2,
      failed: 1,
      passRate: 0.5,
    });
    expect(failingIds).toEqual(['O2']);
  });

  it('passes with a null pass rate when the population is empty', async () => {
    const { result } = await runOnFixture(rule(), {});
    expect(result).toMatchObject({ status: 'passed', population: 0, passRate: null });
  });

  it('binds named parameters, including lists and integers', async () => {
    const { failingIds } = await runOnFixture(
      rule({
        params: { names: ['Lost'], min: 60 },
        failures:
          "SELECT id AS record_id, name AS record_name, accountid AS account_id, json_object('a', amount) AS detail FROM opportunity WHERE list_contains($names, name) AND amount < $min",
      }),
      opportunities,
    );
    expect(failingIds).toEqual(['O2']);
  });

  it('marks draft rules as not scored', async () => {
    const { result } = await runOnFixture(rule({ status: 'draft' }), opportunities);
    expect(result).toMatchObject({ status: 'failed', scored: false });
  });

  it('records an error, and stores no failures, for a non-SELECT statement', async () => {
    const { result, failingIds } = await runOnFixture(
      rule({ failures: 'DELETE FROM opportunity' }),
      opportunities,
    );
    expect(result.status).toBe('error');
    expect(result.error).toMatch(/single SELECT/);
    expect(failingIds).toEqual([]);
  });

  it('rejects failures that are not in the population', async () => {
    const { result } = await runOnFixture(
      rule({ population: "SELECT id FROM opportunity WHERE name = 'Won'" }),
      opportunities,
    );
    expect(result.status).toBe('error');
    expect(result.error).toMatch(/not in the rule's population/);
  });

  it('requires the four failure columns', async () => {
    const { result } = await runOnFixture(
      rule({ failures: 'SELECT id AS record_id FROM opportunity' }),
      opportunities,
    );
    expect(result.error).toMatch(/exactly record_id, record_name, account_id, detail/);
  });

  it('reports a missing parameter as an error', async () => {
    const { result } = await runOnFixture(
      rule({ population: 'SELECT id FROM opportunity WHERE amount > $threshold' }),
      opportunities,
    );
    expect(result.error).toMatch(/no value for parameter \$threshold/);
  });
});

describe('skip logic', () => {
  const skipped = (r: LoadedRule, env = fullEnvironment) => executorEnvRun(r, env);

  it('skips rules whose field is unavailable, with the reason', async () => {
    const result = await skipped(rule(), {
      ...fullEnvironment,
      fieldProblem: (o, f) => `field ${o}.${f} not visible`,
    });
    expect(result).toMatchObject({
      status: 'skipped',
      skipReason: 'field Opportunity.IsWon not visible',
    });
  });

  it('skips rules for features the org does not use as not applicable', async () => {
    const result = await skipped(
      rule({ requires: { objects: [], fields: [], features: ['mdq'] } }),
      { ...fullEnvironment, hasFeature: () => false },
    );
    expect(result.skipReason).toBe('not applicable: mdq not used in this org');
  });

  it('skips proposed rules and rules turned off by the client', async () => {
    expect((await skipped(rule({ status: 'proposed' }))).skipReason).toBe(
      'proposed rule, not yet approved',
    );
    expect((await skipped(rule({ disabledReason: 'turned off in client config' }))).status).toBe(
      'skipped',
    );
  });
});

describe('loader', () => {
  const ruleYaml = (id: string, extra = '') => `id: ${id}
version: 1
status: approved
title: Test
layer: Sales
object: Opportunity
severity: High
category: Validity
why: test
requires:
  objects: [Opportunity]
  fields: [Opportunity.IsWon]
  features: []
params:
  days: 90
population: SELECT id FROM opportunity
failures: SELECT 1
${extra}`;

  async function packDir(files: Record<string, string>) {
    const root = await mkdtemp(path.join(tmpdir(), 'dha-rules-'));
    await mkdir(path.join(root, 'p'));
    await writeFile(
      path.join(root, 'p', 'pack.yaml'),
      'name: p\nversion: "1"\ndescription: test\n',
    );
    for (const [name, content] of Object.entries(files)) {
      await writeFile(path.join(root, 'p', name), content);
    }
    return root;
  }

  it('loads a pack and lists the fields its rules need', async () => {
    const rulesDir = await packDir({ 'TST-01.yaml': ruleYaml('TST-01') });
    const { rules, packs } = await loadRules({ rulesDir, packs: ['p'] });
    expect(packs[0]!.name).toBe('p');
    expect(rules.map((r) => r.id)).toEqual(['TST-01']);
    expect(requiredFields(rules)).toEqual(['Opportunity.IsWon']);
  });

  it('rejects an invalid rule file with the failing field', async () => {
    const rulesDir = await packDir({
      'TST-01.yaml': ruleYaml('TST-01').replace('severity: High', 'severity: Urgent'),
    });
    await expect(loadRules({ rulesDir, packs: ['p'] })).rejects.toThrow(/severity/);
  });

  it('requires the file name to match the rule id', async () => {
    const rulesDir = await packDir({ 'TST-02.yaml': ruleYaml('TST-01') });
    await expect(loadRules({ rulesDir, packs: ['p'] })).rejects.toThrow(/name it TST-01.yaml/);
  });

  it('applies client overrides: off, severity and params', () => {
    const [off, changed] = applyOverrides(
      [rule({ id: 'A-01' }), rule({ id: 'B-01', params: { days: 90, x: 1 } })],
      {
        client: 'c',
        rules: { 'A-01': { enabled: false }, 'B-01': { severity: 'Low', params: { days: 30 } } },
        statusMap: {},
      },
    );
    expect(off!.disabledReason).toBe('turned off in client config');
    expect(changed).toMatchObject({ severity: 'Low', params: { days: 30, x: 1 } });
  });
});
