import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Plan } from '../../src/core/plan.js';
import type { OrgProfile } from '../../src/source/salesforce/discover.js';
import { csvToParquet, openDatabase, queryRows } from '../../src/store/duckdb.js';
import { loadDatabase, parentsFile, rawFile } from '../../src/store/load.js';
import { duckType } from '../../src/store/type-map.js';

describe('duckType', () => {
  it('maps Salesforce types per the spec', () => {
    expect(duckType('reference')).toBe('VARCHAR');
    expect(duckType('boolean')).toBe('BOOLEAN');
    expect(duckType('int')).toBe('BIGINT');
    expect(duckType('currency')).toBe('DOUBLE');
    expect(duckType('date')).toBe('DATE');
    expect(duckType('datetime')).toBe('TIMESTAMP');
  });
});

describe('loadDatabase', () => {
  it('loads typed tables with _in_window from raw and parent files', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'dha-store-'));
    const tmp = await openDatabase(':memory:');
    const write = async (file: string, csv: string) => {
      const csvFile = `${file}.csv`;
      await writeFile(csvFile, csv, 'utf8');
      await csvToParquet(tmp.conn, csvFile, file);
    };
    // Synthetic data only.
    await write(
      rawFile(dir, 'Opportunity'),
      'Id,Name,IsWon,Amount,CloseDate,CreatedDate\n' +
        '006000000000001AAA,"Deal, ""big""",true,1500.5,2024-03-31,2024-01-02T10:20:30.000Z\n' +
        '006000000000002AAA,Small,false,,2024-04-01,2024-01-03T00:00:00.000Z\n',
    );
    await write(rawFile(dir, 'Account'), 'Id,Name\n001000000000001AAA,In window\n');
    await write(parentsFile(dir, 'Account'), 'Id,Name\n001000000000002AAA,Referenced\n');
    await write(
      parentsFile(dir, 'Opportunity'),
      'Id,Name,IsWon,Amount,CloseDate,CreatedDate\n006000000000003AAA,Old,true,5,2019-01-01,2019-01-01T00:00:00Z\n',
    );
    tmp.close();

    const f = (name: string, type: string) => ({ name, type });
    const profile = {
      objects: {
        Opportunity: {
          fields: {
            Id: f('Id', 'id'),
            Name: f('Name', 'string'),
            IsWon: f('IsWon', 'boolean'),
            Amount: f('Amount', 'currency'),
            CloseDate: f('CloseDate', 'date'),
            CreatedDate: f('CreatedDate', 'datetime'),
          },
        },
        Account: { fields: { Id: f('Id', 'id'), Name: f('Name', 'string') } },
      },
    } as unknown as OrgProfile;
    const plan = {
      objects: {
        Opportunity: {
          object: 'Opportunity',
          window: 'window-or-active',
          fields: ['Id', 'Name', 'IsWon', 'Amount', 'CloseDate', 'CreatedDate'],
        },
        Account: { object: 'Account', window: 'referenced', fields: ['Id', 'Name'] },
      },
    } as unknown as Plan;

    const databaseFile = path.join(dir, 'health.duckdb');
    const counts = await loadDatabase({ databaseFile, rawDir: dir, plan, profile });
    expect(counts).toEqual({
      Opportunity: { extracted: 2, inWindow: 2, context: 1 },
      // Referenced accounts count as in scope.
      Account: { extracted: 1, inWindow: 2, context: 0 },
    });

    const db = await openDatabase(databaseFile, { readOnly: true });
    const rows = await queryRows(db.conn, 'SELECT * FROM opportunity ORDER BY id');
    db.close();
    expect(rows[0]).toEqual({
      id: '006000000000001AAA',
      name: 'Deal, "big"',
      iswon: true,
      amount: 1500.5,
      closedate: new Date('2024-03-31T00:00:00Z'),
      createddate: new Date('2024-01-02T10:20:30Z'),
      _in_window: true,
    });
    expect(rows[1]!.amount).toBeNull();
    expect(rows[2]).toMatchObject({ id: '006000000000003AAA', _in_window: false });
  });
});
