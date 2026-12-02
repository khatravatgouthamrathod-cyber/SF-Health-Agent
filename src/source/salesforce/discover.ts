import { mapLimit } from '../../core/map-limit.js';
import type { DescribeObject, SfApi } from './api.js';
import type { OrgIdentity } from './auth.js';
import { readLimits, type LimitSnapshot } from './limits.js';
import { INFORMATIONAL_OBJECTS, IN_SCOPE_OBJECTS, STATUS_FIELDS } from './objects.js';

export interface FieldProfile {
  name: string;
  label: string;
  type: string;
  nillable: boolean;
  createable: boolean;
  custom: boolean;
  calculated: boolean;
  referenceTo: string[];
  picklistValues?: { value: string; label: string; active: boolean }[];
}

export interface ObjectProfile {
  name: string;
  layer: string;
  exists: boolean;
  label?: string;
  custom?: boolean;
  /** Fields visible to the running user, keyed by API name. */
  fields: Record<string, FieldProfile>;
  /** Fields that exist in the org but are hidden from the running user; null if unknown. */
  notVisibleFields: string[] | null;
}

export interface ValidationRuleInfo {
  id: string;
  object: string;
  name: string;
  active: boolean;
  errorMessage: string;
  errorDisplayField: string | null;
  description: string | null;
  formula: string | null;
}

export interface FeatureFlags {
  multiCurrency: boolean;
  mdq: boolean;
  blockPricing: boolean;
  evergreen: boolean;
  amendments: boolean;
  renewals: boolean;
}

export interface OrgProfile {
  schemaVersion: '1.0';
  discoveredAt: string;
  identity: OrgIdentity;
  objects: Record<string, ObjectProfile>;
  validationRules: ValidationRuleInfo[];
  features: FeatureFlags;
  /** Distinct values in use, keyed "Object.Field". */
  statusValues: Record<string, { value: string | null; count: number }[]>;
  /** Record counts per object; `approximate` from /limits/recordCount, else exact COUNT(). */
  recordCounts: Record<string, { count: number; approximate: boolean } | null>;
  /** Objects outside the spec's scope, counted for information only. */
  informationalCounts: Record<string, number | null>;
  limits: LimitSnapshot;
  warnings: string[];
}

/** FieldDefinition entries that never appear in describe, so they are not "hidden" fields. */
const PSEUDO_FIELDS = new Set([
  'userrecordaccessid',
  'emailpreferences',
  'userpermissions',
  'userpreferences',
]);

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

const soqlString = (value: string) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

export function toObjectProfile(
  name: string,
  layer: string,
  describe: DescribeObject,
  allFieldNames: string[] | null,
): ObjectProfile {
  const fields: Record<string, FieldProfile> = {};
  for (const f of describe.fields) {
    const field: FieldProfile = {
      name: f.name,
      label: f.label,
      type: f.type,
      nillable: f.nillable,
      createable: f.createable,
      custom: f.custom,
      calculated: f.calculated,
      referenceTo: f.referenceTo ?? [],
    };
    if (f.picklistValues && f.picklistValues.length > 0) {
      field.picklistValues = f.picklistValues.map((p) => ({
        value: p.value,
        label: p.label,
        active: p.active,
      }));
    }
    fields[f.name] = field;
  }
  const visible = new Set(Object.keys(fields).map((n) => n.toLowerCase()));
  return {
    name,
    layer,
    exists: true,
    label: describe.label,
    custom: describe.custom,
    fields,
    notVisibleFields: allFieldNames
      ? allFieldNames
          .filter((n) => !visible.has(n.toLowerCase()) && !PSEUDO_FIELDS.has(n.toLowerCase()))
          .sort()
      : null,
  };
}

async function describeObjects(api: SfApi, warnings: string[], extraObjects: string[]) {
  const available = new Set((await api.describeGlobal()).map((n) => n.toLowerCase()));
  const wanted = [
    ...IN_SCOPE_OBJECTS,
    ...extraObjects
      .filter((n) => !IN_SCOPE_OBJECTS.some((o) => o.name === n))
      .map((name) => ({ name, layer: 'Rule dependency' })),
  ];

  const profiles = await mapLimit(wanted, 5, async ({ name, layer }): Promise<ObjectProfile> => {
    const missing: ObjectProfile = {
      name,
      layer,
      exists: false,
      fields: {},
      notVisibleFields: null,
    };
    if (!available.has(name.toLowerCase())) return missing;
    try {
      const describe = await api.describe(name);
      let allFieldNames: string[] | null = null;
      try {
        const defs = await api.query<{ QualifiedApiName: string }>(
          `SELECT QualifiedApiName FROM FieldDefinition WHERE EntityDefinition.QualifiedApiName = ${soqlString(name)}`,
        );
        allFieldNames = defs.map((d) => d.QualifiedApiName);
      } catch (error) {
        warnings.push(`${name}: could not check hidden fields (${message(error)})`);
      }
      return toObjectProfile(name, layer, describe, allFieldNames);
    } catch (error) {
      warnings.push(`${name}: describe failed (${message(error)})`);
      return missing;
    }
  });

  return { available, objects: Object.fromEntries(profiles.map((p) => [p.name, p])) };
}

interface ValidationRuleRow {
  Id: string;
  ValidationName: string;
  Active: boolean;
  ErrorMessage: string;
  EntityDefinition?: { QualifiedApiName?: string } | null;
}

interface ValidationRuleMetadataRow {
  Id: string;
  Metadata?: {
    errorConditionFormula?: string | null;
    errorDisplayField?: string | null;
    description?: string | null;
  } | null;
}

async function discoverValidationRules(
  api: SfApi,
  objectNames: string[],
  warnings: string[],
): Promise<ValidationRuleInfo[]> {
  const inScope = new Set(objectNames.map((n) => n.toLowerCase()));
  let rows: ValidationRuleRow[];
  try {
    rows = await api.toolingQuery<ValidationRuleRow>(
      'SELECT Id, ValidationName, Active, ErrorMessage, EntityDefinition.QualifiedApiName FROM ValidationRule',
    );
  } catch (error) {
    warnings.push(`Validation rules: could not list them (${message(error)})`);
    return [];
  }
  const relevant = rows.filter((r) =>
    inScope.has((r.EntityDefinition?.QualifiedApiName ?? '').toLowerCase()),
  );

  // The Tooling API returns Metadata (which holds the formula) only one record at a time.
  const rules = await mapLimit(relevant, 5, async (row): Promise<ValidationRuleInfo> => {
    let metadata: ValidationRuleMetadataRow['Metadata'] = null;
    try {
      const [detail] = await api.toolingQuery<ValidationRuleMetadataRow>(
        `SELECT Id, Metadata FROM ValidationRule WHERE Id = ${soqlString(row.Id)}`,
      );
      metadata = detail?.Metadata ?? null;
    } catch (error) {
      warnings.push(`Validation rule ${row.ValidationName}: no formula (${message(error)})`);
    }
    return {
      id: row.Id,
      object: row.EntityDefinition?.QualifiedApiName ?? '',
      name: row.ValidationName,
      active: row.Active,
      errorMessage: row.ErrorMessage,
      errorDisplayField: metadata?.errorDisplayField ?? null,
      description: metadata?.description ?? null,
      formula: metadata?.errorConditionFormula ?? null,
    };
  });
  return rules.sort((a, b) => a.object.localeCompare(b.object) || a.name.localeCompare(b.name));
}

function hasField(objects: Record<string, ObjectProfile>, object: string, field: string) {
  return Boolean(objects[object]?.fields[field]);
}

async function discoverFeatures(
  api: SfApi,
  objects: Record<string, ObjectProfile>,
  warnings: string[],
): Promise<FeatureFlags> {
  const anyRecord = async (object: string, field: string, where: string, flag: string) => {
    if (!hasField(objects, object, field)) return false;
    try {
      const rows = await api.query(`SELECT Id FROM ${object} WHERE ${where} LIMIT 1`);
      return rows.length > 0;
    } catch (error) {
      warnings.push(`Feature flag ${flag}: query failed, assumed false (${message(error)})`);
      return false;
    }
  };

  return {
    multiCurrency: hasField(objects, 'Account', 'CurrencyIsoCode'),
    mdq: await anyRecord(
      'SBQQ__QuoteLine__c',
      'SBQQ__SegmentIndex__c',
      'SBQQ__SegmentIndex__c != null',
      'mdq',
    ),
    blockPricing: await anyRecord(
      'Product2',
      'SBQQ__PricingMethod__c',
      "SBQQ__PricingMethod__c = 'Block'",
      'blockPricing',
    ),
    evergreen: await anyRecord(
      'Contract',
      'SBQQ__Evergreen__c',
      'SBQQ__Evergreen__c = true',
      'evergreen',
    ),
    amendments: await anyRecord(
      'SBQQ__Quote__c',
      'SBQQ__Type__c',
      "SBQQ__Type__c = 'Amendment'",
      'amendments',
    ),
    renewals: await anyRecord(
      'SBQQ__Quote__c',
      'SBQQ__Type__c',
      "SBQQ__Type__c = 'Renewal'",
      'renewals',
    ),
  };
}

async function discoverStatusValues(
  api: SfApi,
  objects: Record<string, ObjectProfile>,
  warnings: string[],
) {
  const result: OrgProfile['statusValues'] = {};
  for (const { object, field } of STATUS_FIELDS) {
    if (!hasField(objects, object, field)) continue;
    try {
      const rows = await api.query<{ value: string | null; n: number }>(
        `SELECT ${field} value, COUNT(Id) n FROM ${object} GROUP BY ${field}`,
      );
      result[`${object}.${field}`] = rows
        .map((r) => ({ value: r.value, count: r.n }))
        .sort((a, b) => b.count - a.count);
    } catch (error) {
      warnings.push(`Status values ${object}.${field}: query failed (${message(error)})`);
    }
  }
  return result;
}

async function countRecords(api: SfApi, objectNames: string[], warnings: string[]) {
  const counts: Record<string, { count: number; approximate: boolean } | null> = {};
  if (objectNames.length === 0) return counts;

  try {
    const result = await api.get<{ sObjects: { name: string; count: number }[] }>(
      `/limits/recordCount?sObjects=${objectNames.join(',')}`,
    );
    for (const s of result.sObjects) counts[s.name] = { count: s.count, approximate: true };
  } catch (error) {
    warnings.push(`Approximate record counts unavailable (${message(error)})`);
  }

  // /limits/recordCount omits objects it has no statistics for; count those exactly.
  for (const name of objectNames) {
    if (counts[name]) continue;
    try {
      const rows = await api.query<{ n: number }>(`SELECT COUNT(Id) n FROM ${name}`);
      counts[name] = { count: rows[0]?.n ?? 0, approximate: false };
    } catch (error) {
      counts[name] = null;
      warnings.push(`${name}: record count failed (${message(error)})`);
    }
  }
  return counts;
}

/**
 * Discovery (ARCHITECTURE.md §6.2): describes the in-scope objects and records validation
 * rules, feature flags, status values in use, record counts and API limits. Read-only.
 */
export async function discover(
  api: SfApi,
  identity: OrgIdentity,
  options: { extraObjects?: string[] } = {},
): Promise<OrgProfile> {
  const warnings: string[] = [];

  console.log('Describing in-scope objects...');
  const { available, objects } = await describeObjects(api, warnings, options.extraObjects ?? []);
  const existing = Object.values(objects)
    .filter((o) => o.exists)
    .map((o) => o.name);
  const missing = Object.values(objects)
    .filter((o) => !o.exists)
    .map((o) => o.name);
  console.log(
    `Described ${existing.length} objects` +
      (missing.length ? `; not found in org: ${missing.join(', ')}` : ''),
  );

  console.log('Reading validation rules...');
  const validationRules = await discoverValidationRules(api, existing, warnings);
  console.log(
    `Found ${validationRules.length} validation rules (${validationRules.filter((r) => r.active).length} active)`,
  );

  console.log('Checking feature flags...');
  const features = await discoverFeatures(api, objects, warnings);

  console.log('Reading status values in use...');
  const statusValues = await discoverStatusValues(api, objects, warnings);

  console.log('Counting records...');
  const recordCounts = await countRecords(api, existing, warnings);

  const informationalCounts: Record<string, number | null> = {};
  for (const name of INFORMATIONAL_OBJECTS) {
    if (!available.has(name.toLowerCase())) continue;
    try {
      const rows = await api.query<{ n: number }>(`SELECT COUNT(Id) n FROM ${name}`);
      informationalCounts[name] = rows[0]?.n ?? 0;
    } catch (error) {
      informationalCounts[name] = null;
      warnings.push(`${name}: informational count failed (${message(error)})`);
    }
  }

  console.log('Reading API limits...');
  let limits: LimitSnapshot = {};
  try {
    limits = await readLimits(api);
  } catch (error) {
    warnings.push(`API limits unavailable (${message(error)})`);
  }

  return {
    schemaVersion: '1.0',
    discoveredAt: new Date().toISOString(),
    identity,
    objects,
    validationRules,
    features,
    statusValues,
    recordCounts,
    informationalCounts,
    limits,
    warnings,
  };
}
