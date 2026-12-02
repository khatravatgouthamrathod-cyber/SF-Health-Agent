import type { OrgProfile } from '../source/salesforce/discover.js';
import { CORE_FIELDS, SYSTEM_FIELDS } from '../source/salesforce/fields.js';
import { IN_SCOPE_OBJECTS, type WindowKind } from '../source/salesforce/objects.js';
import { windowCondition, windowStart } from '../source/salesforce/window.js';
import type { ClientConfig, Config } from './config.js';

export interface ObjectPlan {
  object: string;
  layer: string;
  window: WindowKind;
  fields: string[];
  dropped: { field: string; reason: 'not in org' | 'not visible' | 'compound field' }[];
  where: string | null;
  soql: string;
}

export interface Plan {
  createdAt: string;
  windowStart: string;
  includeActiveOlder: boolean;
  objects: Record<string, ObjectPlan>;
  skippedObjects: { object: string; reason: string }[];
  /** Filled from M4, when rules are planned. */
  skippedRules: { ruleId: string; reason: string }[];
}

// Bulk API queries cannot select compound fields; their parts are selected instead.
const COMPOUND_TYPES = new Set(['address', 'location']);

/**
 * Plan step (ARCHITECTURE.md §5): decides per object which fields to extract and the window
 * filter. `requiredFields` ("Object.Field") come from the enabled rules.
 */
export function buildPlan(
  profile: OrgProfile,
  config: Config,
  client?: ClientConfig,
  requiredFields: string[] = [],
  today = new Date(),
): Plan {
  const start = windowStart(config.window, today);
  const windowOpts = {
    start,
    includeActiveOlder: config.window.includeActiveOlder,
    inactiveAssetStatuses: client?.statusMap['asset.inactive'],
  };

  const objects: Record<string, ObjectPlan> = {};
  const skippedObjects: Plan['skippedObjects'] = [];

  for (const def of IN_SCOPE_OBJECTS) {
    const obj = profile.objects[def.name];
    if (!obj?.exists) {
      skippedObjects.push({ object: def.name, reason: 'not found in org' });
      continue;
    }

    const byLower = new Map(Object.keys(obj.fields).map((f) => [f.toLowerCase(), f]));
    const hidden = new Set((obj.notVisibleFields ?? []).map((f) => f.toLowerCase()));
    const wanted = [
      ...SYSTEM_FIELDS,
      ...(CORE_FIELDS[def.name] ?? []),
      ...requiredFields
        .filter((f) => f.split('.')[0] === def.name)
        .map((f) => f.slice(def.name.length + 1)),
    ];

    const fields: string[] = [];
    const dropped: ObjectPlan['dropped'] = [];
    const seen = new Set<string>();
    for (const name of wanted) {
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const actual = byLower.get(key);
      if (!actual) {
        // System fields such as Name or CurrencyIsoCode legitimately don't exist everywhere.
        if (!SYSTEM_FIELDS.includes(name)) {
          dropped.push({ field: name, reason: hidden.has(key) ? 'not visible' : 'not in org' });
        }
      } else if (COMPOUND_TYPES.has(obj.fields[actual]!.type)) {
        dropped.push({ field: actual, reason: 'compound field' });
      } else {
        fields.push(actual);
      }
    }

    const where = windowCondition(def.name, windowOpts);
    objects[def.name] = {
      object: def.name,
      layer: def.layer,
      window: def.window,
      fields,
      dropped,
      where,
      soql: `SELECT ${fields.join(', ')} FROM ${def.name}${where ? ` WHERE ${where}` : ''}`,
    };
  }

  return {
    createdAt: today.toISOString(),
    windowStart: start,
    includeActiveOlder: config.window.includeActiveOlder,
    objects,
    skippedObjects,
    skippedRules: [],
  };
}
