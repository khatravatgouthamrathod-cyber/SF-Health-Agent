import type { SfApi } from './api.js';

export const WATCHED_LIMITS = [
  'DailyApiRequests',
  'DailyBulkV2QueryJobs',
  'DailyBulkV2QueryFileStorageMB',
] as const;

export type LimitSnapshot = Record<string, { Max: number; Remaining: number }>;

export async function readLimits(api: SfApi): Promise<LimitSnapshot> {
  const all = await api.get<LimitSnapshot>('/limits');
  const snapshot: LimitSnapshot = {};
  for (const name of WATCHED_LIMITS) {
    const limit = all[name];
    if (limit) snapshot[name] = { Max: limit.Max, Remaining: limit.Remaining };
  }
  return snapshot;
}

/** Returns one message per watched limit whose remaining share is below the floor. */
export function limitsBelowFloor(snapshot: LimitSnapshot, floorPct: number): string[] {
  return Object.entries(snapshot)
    .filter(([, l]) => l.Max > 0 && (l.Remaining / l.Max) * 100 < floorPct)
    .map(
      ([name, l]) =>
        `${name}: ${l.Remaining} of ${l.Max} left (${((l.Remaining / l.Max) * 100).toFixed(1)}%), below the ${floorPct}% floor`,
    );
}
