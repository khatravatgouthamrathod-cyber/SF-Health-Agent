import { describe, expect, it } from 'vitest';
import type { DescribeField, DescribeObject, SfApi } from '../../src/source/salesforce/api.js';
import type { OrgIdentity } from '../../src/source/salesforce/auth.js';
import { discover, toObjectProfile } from '../../src/source/salesforce/discover.js';
import { IN_SCOPE_OBJECTS } from '../../src/source/salesforce/objects.js';

const identity: OrgIdentity = {
  alias: 'test',
  orgId: '00D000000000001AAA',
  username: 'tester@example.com',
  userId: '005000000000001AAA',
  userDisplayName: 'Tester',
  instanceUrl: 'https://example.my.salesforce.com',
  apiVersion: '62.0',
  packages: [{ namespace: 'SBQQ', version: '262.7' }],
  hasCPQ: true,
  hasBilling: false,
};

function field(name: string, extra: Partial<DescribeField> = {}): DescribeField {
  return {
    name,
    label: name,
    type: 'string',
    nillable: true,
    createable: true,
    custom: name.endsWith('__c'),
    calculated: false,
    ...extra,
  };
}

const describes: Record<string, DescribeObject> = {
  Account: {
    name: 'Account',
    label: 'Account',
    custom: false,
    queryable: true,
    fields: [field('Id', { type: 'id' }), field('Name'), field('CurrencyIsoCode')],
  },
  Opportunity: {
    name: 'Opportunity',
    label: 'Opportunity',
    custom: false,
    queryable: true,
    fields: [
      field('Id', { type: 'id' }),
      field('StageName', {
        type: 'picklist',
        picklistValues: [
          { value: 'Closed Won', label: 'Closed Won', active: true },
          { value: 'Legacy', label: 'Legacy', active: false },
        ],
      }),
      field('AccountId', { type: 'reference', referenceTo: ['Account'] }),
    ],
  },
  SBQQ__Quote__c: {
    name: 'SBQQ__Quote__c',
    label: 'Quote',
    custom: true,
    queryable: true,
    fields: [field('Id', { type: 'id' }), field('SBQQ__Type__c', { type: 'picklist' })],
  },
};

/** A fake org: only the objects above exist, and queries are answered by pattern. */
function fakeApi(): SfApi & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async describeGlobal() {
      return [...Object.keys(describes), 'Quote'];
    },
    async describe(object) {
      const d = describes[object];
      if (!d) throw new Error(`unknown ${object}`);
      return d;
    },
    async query<T>(soql: string): Promise<T[]> {
      calls.push(soql);
      if (soql.includes('FROM FieldDefinition')) {
        if (soql.includes("'Opportunity'")) {
          return [
            { QualifiedApiName: 'Id' },
            { QualifiedApiName: 'StageName' },
            { QualifiedApiName: 'AccountId' },
            { QualifiedApiName: 'Secret__c' },
            { QualifiedApiName: 'UserRecordAccessId' },
          ] as T[];
        }
        if (soql.includes("'SBQQ__Quote__c'")) throw new Error('FieldDefinition not supported');
        return [];
      }
      if (soql.includes("SBQQ__Type__c = 'Amendment'")) return [{ Id: 'a' }] as T[];
      if (soql.includes("SBQQ__Type__c = 'Renewal'")) return [] as T[];
      if (soql.startsWith('SELECT StageName value')) {
        return [
          { value: 'Prospecting', n: 3 },
          { value: 'Closed Won', n: 10 },
        ] as T[];
      }
      if (soql === 'SELECT COUNT(Id) n FROM SBQQ__Quote__c') return [{ n: 7 }] as T[];
      if (soql === 'SELECT COUNT(Id) n FROM Quote') return [{ n: 42 }] as T[];
      throw new Error(`unexpected query: ${soql}`);
    },
    async toolingQuery<T>(soql: string): Promise<T[]> {
      calls.push(soql);
      if (soql.includes('WHERE Id =')) {
        return [{ Id: 'v1', Metadata: { errorConditionFormula: 'ISBLANK(Name)' } }] as T[];
      }
      return [
        {
          Id: 'v1',
          ValidationName: 'Name_Required',
          Active: true,
          ErrorMessage: 'Name is required',
          EntityDefinition: { QualifiedApiName: 'Account' },
        },
        {
          Id: 'v2',
          ValidationName: 'Lead_Rule',
          Active: true,
          ErrorMessage: 'not in scope',
          EntityDefinition: { QualifiedApiName: 'Lead' },
        },
      ] as T[];
    },
    async get<T>(path: string): Promise<T> {
      calls.push(`GET ${path}`);
      if (path.startsWith('/limits/recordCount')) {
        return {
          sObjects: [
            { name: 'Account', count: 100 },
            { name: 'Opportunity', count: 50 },
          ],
        } as T;
      }
      if (path === '/limits') {
        return {
          DailyApiRequests: { Max: 1000, Remaining: 900 },
          SomethingElse: { Max: 1, Remaining: 1 },
        } as T;
      }
      throw new Error(`unexpected GET ${path}`);
    },
  };
}

describe('toObjectProfile', () => {
  it('keys fields by name and keeps picklist active flags', () => {
    const profile = toObjectProfile('Opportunity', 'Sales', describes.Opportunity!, null);
    expect(profile.exists).toBe(true);
    expect(profile.fields.AccountId?.referenceTo).toEqual(['Account']);
    expect(profile.fields.StageName?.picklistValues).toEqual([
      { value: 'Closed Won', label: 'Closed Won', active: true },
      { value: 'Legacy', label: 'Legacy', active: false },
    ]);
    expect(profile.fields.Id?.picklistValues).toBeUndefined();
    expect(profile.notVisibleFields).toBeNull();
  });

  it('reports fields hidden from the user, ignoring pseudo-fields', () => {
    const profile = toObjectProfile('Opportunity', 'Sales', describes.Opportunity!, [
      'Id',
      'stagename',
      'Secret__c',
      'UserRecordAccessId',
    ]);
    expect(profile.notVisibleFields).toEqual(['Secret__c']);
  });
});

describe('discover', () => {
  it('builds an org profile from a fake org', async () => {
    const api = fakeApi();
    const profile = await discover(api, identity);

    // Every in-scope object is listed; those not in the org are marked missing.
    expect(Object.keys(profile.objects)).toHaveLength(IN_SCOPE_OBJECTS.length);
    expect(profile.objects.Account?.exists).toBe(true);
    expect(profile.objects.Contract?.exists).toBe(false);
    expect(profile.objects.Opportunity?.notVisibleFields).toEqual(['Secret__c']);
    expect(profile.objects.SBQQ__Quote__c?.notVisibleFields).toBeNull();

    // Only in-scope validation rules, with formulas fetched one at a time.
    expect(profile.validationRules).toEqual([
      {
        id: 'v1',
        object: 'Account',
        name: 'Name_Required',
        active: true,
        errorMessage: 'Name is required',
        errorDisplayField: null,
        description: null,
        formula: 'ISBLANK(Name)',
      },
    ]);

    // Flags whose fields are missing are false without querying.
    expect(profile.features).toEqual({
      multiCurrency: true,
      mdq: false,
      blockPricing: false,
      evergreen: false,
      amendments: true,
      renewals: false,
    });
    expect(api.calls.some((c) => c.includes('SBQQ__SegmentIndex__c'))).toBe(false);

    expect(profile.statusValues).toEqual({
      'Opportunity.StageName': [
        { value: 'Closed Won', count: 10 },
        { value: 'Prospecting', count: 3 },
      ],
    });

    // Approximate counts where available, exact COUNT() for the rest.
    expect(profile.recordCounts).toEqual({
      Account: { count: 100, approximate: true },
      Opportunity: { count: 50, approximate: true },
      SBQQ__Quote__c: { count: 7, approximate: false },
    });
    expect(profile.informationalCounts).toEqual({ Quote: 42 });
    expect(profile.limits).toEqual({ DailyApiRequests: { Max: 1000, Remaining: 900 } });

    expect(profile.warnings).toEqual([
      'SBQQ__Quote__c: could not check hidden fields (FieldDefinition not supported)',
    ]);
  });
});
