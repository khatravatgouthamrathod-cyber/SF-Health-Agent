import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/core/config.js';
import { buildPlan } from '../../src/core/plan.js';
import type { OrgProfile } from '../../src/source/salesforce/discover.js';
import { windowCondition, windowStart } from '../../src/source/salesforce/window.js';
import path from 'node:path';

const start = '2022-12-02T00:00:00Z';
const strict = { start, includeActiveOlder: false };
const withActive = { start, includeActiveOlder: true, inactiveAssetStatuses: ['Obsolete'] };

describe('windowStart', () => {
  it('goes back `years` from today at UTC midnight', () => {
    expect(windowStart({ years: 4 }, new Date('2026-12-02T15:30:00Z'))).toBe(start);
  });

  it('prefers a fixed start date', () => {
    expect(windowStart({ years: 4, start: '2023-01-01' })).toBe('2023-01-01T00:00:00Z');
  });
});

describe('windowCondition', () => {
  it('takes everything for master data', () => {
    expect(windowCondition('Product2', strict)).toBeNull();
    expect(windowCondition('User', strict)).toBeNull();
  });

  it('uses only CreatedDate in a strict window', () => {
    expect(windowCondition('Opportunity', strict)).toBe(`CreatedDate >= ${start}`);
    expect(windowCondition('Contract', strict)).toBe(`CreatedDate >= ${start}`);
    expect(windowCondition('Account', strict)).toBe(`CreatedDate >= ${start}`);
  });

  it('adds "still active" conditions when older active records are included', () => {
    expect(windowCondition('Opportunity', withActive)).toBe(
      `(CreatedDate >= ${start} OR IsClosed = false)`,
    );
    expect(windowCondition('Quote', withActive)).toBe(
      `(CreatedDate >= ${start} OR Opportunity.IsClosed = false)`,
    );
    expect(windowCondition('Asset', withActive)).toBe(
      `(CreatedDate >= ${start} OR ((UsageEndDate >= TODAY OR UsageEndDate = null) AND Status NOT IN ('Obsolete')))`,
    );
  });

  it('makes children mirror their parent through the relationship', () => {
    expect(windowCondition('SBQQ__QuoteLine__c', strict)).toBe(
      `SBQQ__Quote__r.CreatedDate >= ${start}`,
    );
    expect(windowCondition('SBQQ__QuoteLine__c', withActive)).toBe(
      `(SBQQ__Quote__r.CreatedDate >= ${start} OR SBQQ__Quote__r.SBQQ__Opportunity2__r.IsClosed = false)`,
    );
    expect(windowCondition('QuoteLineItem', strict)).toBe(`Quote.CreatedDate >= ${start}`);
  });

  it('keeps subscriptions under an in-window contract', () => {
    expect(windowCondition('SBQQ__Subscription__c', strict)).toBe(
      `(CreatedDate >= ${start} OR SBQQ__Contract__r.CreatedDate >= ${start})`,
    );
  });
});

describe('buildPlan', () => {
  const field = (name: string, type = 'string') => ({
    name,
    label: name,
    type,
    nillable: true,
    createable: true,
    custom: false,
    calculated: false,
    referenceTo: [],
  });
  const profile = {
    objects: {
      Opportunity: {
        name: 'Opportunity',
        layer: 'Sales',
        exists: true,
        fields: Object.fromEntries(
          ['Id', 'Name', 'CreatedDate', 'AccountId', 'IsWon', 'CloseDate'].map((f) => [
            f,
            field(f),
          ]),
        ),
        notVisibleFields: ['Amount'],
      },
      Account: {
        name: 'Account',
        layer: 'Customer master',
        exists: true,
        fields: {
          Id: field('Id'),
          BillingCity: field('BillingCity'),
          BillingAddress: field('BillingAddress', 'address'),
          Custom__c: field('Custom__c'),
        },
        notVisibleFields: [],
      },
    },
  } as unknown as OrgProfile;

  it('selects present fields, records dropped ones and builds the SOQL', async () => {
    const { config } = await loadConfig({ configDir: path.resolve('config') });
    const plan = buildPlan(
      profile,
      config,
      undefined,
      ['Account.BillingAddress', 'Account.custom__c'],
      new Date('2026-12-02T00:00:00Z'),
    );

    expect(plan.windowStart).toBe(start);
    const opp = plan.objects.Opportunity!;
    expect(opp.fields).toEqual(['Id', 'Name', 'CreatedDate', 'AccountId', 'IsWon', 'CloseDate']);
    expect(opp.dropped).toContainEqual({ field: 'Amount', reason: 'not visible' });
    expect(opp.dropped).toContainEqual({ field: 'StageName', reason: 'not in org' });
    expect(opp.soql).toBe(
      `SELECT Id, Name, CreatedDate, AccountId, IsWon, CloseDate FROM Opportunity WHERE CreatedDate >= ${start}`,
    );

    const account = plan.objects.Account!;
    expect(account.fields).toEqual(['Id', 'BillingCity', 'Custom__c']);
    expect(account.dropped).toContainEqual({ field: 'BillingAddress', reason: 'compound field' });

    expect(plan.skippedObjects).toContainEqual({ object: 'Contract', reason: 'not found in org' });
  });
});
