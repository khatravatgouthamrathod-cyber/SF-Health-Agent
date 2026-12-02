import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { mapLimit } from '../../src/core/map-limit.js';
import { newRunId, runContextFor } from '../../src/core/run-context.js';
import { limitsBelowFloor } from '../../src/source/salesforce/limits.js';

describe('mapLimit', () => {
  it('keeps order and never exceeds the limit', async () => {
    let inFlight = 0;
    let peak = 0;
    const result = await mapLimit([5, 1, 4, 2, 3], 2, async (n) => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((r) => setTimeout(r, n));
      inFlight--;
      return n * 10;
    });
    expect(result).toEqual([50, 10, 40, 20, 30]);
    expect(peak).toBe(2);
  });

  it('handles an empty list', async () => {
    expect(await mapLimit([], 3, async (n) => n)).toEqual([]);
  });
});

describe('run context', () => {
  it('formats run ids as YYYYMMDD-HHmmss', () => {
    expect(newRunId(new Date(2026, 11, 2, 9, 5, 7))).toBe('20261202-090507');
  });

  it('lays out the run folder per the spec', () => {
    const ctx = runContextFor({
      client: 'acme',
      orgAlias: 'acme-prod',
      runId: '20261202-090507',
      runsDir: '/runs',
    });
    expect(ctx.dir).toBe(path.join('/runs', 'acme', 'acme-prod', '20261202-090507'));
    expect(ctx.paths.orgProfile).toBe(path.join(ctx.dir, 'org_profile.json'));
    expect(ctx.paths.auditLog).toBe(path.join(ctx.dir, 'logs', 'audit.jsonl'));
  });
});

describe('limitsBelowFloor', () => {
  it('flags only limits under the floor', () => {
    const messages = limitsBelowFloor(
      {
        DailyApiRequests: { Max: 1000, Remaining: 150 },
        DailyBulkV2QueryJobs: { Max: 100, Remaining: 50 },
        DailyBulkV2QueryFileStorageMB: { Max: 0, Remaining: 0 },
      },
      20,
    );
    expect(messages).toEqual(['DailyApiRequests: 150 of 1000 left (15.0%), below the 20% floor']);
  });
});
