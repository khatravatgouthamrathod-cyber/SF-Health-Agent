import { IN_SCOPE_OBJECTS } from './objects.js';

export interface WindowOptions {
  /** Window start as a SOQL datetime literal, e.g. 2022-12-02T00:00:00Z. */
  start: string;
  includeActiveOlder: boolean;
  /** statusMap["asset.inactive"]: asset statuses that are not active. */
  inactiveAssetStatuses?: string[];
}

/** First day of the window: window.start if set, else `years` before today (UTC midnight). */
export function windowStart(window: { years: number; start?: string }, today = new Date()) {
  if (window.start) return `${window.start}T00:00:00Z`;
  const d = new Date(
    Date.UTC(today.getUTCFullYear() - window.years, today.getUTCMonth(), today.getUTCDate()),
  );
  return d.toISOString().replace('.000Z', 'Z');
}

const soqlString = (value: string) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** Children mirror their parent's window through this relationship (§7). */
const PARENT_OF: Record<string, { object: string; relationship: string }> = {
  OpportunityLineItem: { object: 'Opportunity', relationship: 'Opportunity' },
  SBQQ__QuoteLine__c: { object: 'SBQQ__Quote__c', relationship: 'SBQQ__Quote__r' },
  SBQQ__QuoteLineGroup__c: { object: 'SBQQ__Quote__c', relationship: 'SBQQ__Quote__r' },
  QuoteLineItem: { object: 'Quote', relationship: 'Quote' },
  OrderItem: { object: 'Order', relationship: 'Order' },
};

/** "Still active" conditions by object (§7), with field paths prefixed by `p`. */
function activeClause(object: string, p: string, opts: WindowOptions): string | null {
  switch (object) {
    case 'Opportunity':
      return `${p}IsClosed = false`;
    case 'SBQQ__Quote__c':
      return `${p}SBQQ__Opportunity2__r.IsClosed = false`;
    case 'Quote':
      return `${p}Opportunity.IsClosed = false`;
    case 'Contract':
      return `(${p}Status = 'Activated' AND (${p}EndDate >= TODAY OR ${p}EndDate = null))`;
    case 'SBQQ__Subscription__c':
      return (
        `((${p}SBQQ__EndDate__c >= TODAY OR ${p}SBQQ__EndDate__c = null) AND ` +
        `(${p}SBQQ__TerminatedDate__c = null OR ${p}SBQQ__TerminatedDate__c >= TODAY))`
      );
    case 'Asset': {
      const dates = `(${p}UsageEndDate >= TODAY OR ${p}UsageEndDate = null)`;
      const inactive = opts.inactiveAssetStatuses ?? [];
      return inactive.length
        ? `(${dates} AND ${p}Status NOT IN (${inactive.map(soqlString).join(', ')}))`
        : dates;
    }
    default:
      return null;
  }
}

/**
 * The SOQL WHERE condition selecting an object's in-window records, or null for "everything".
 * `prefix` is a relationship path (e.g. "SBQQ__Quote__r.") so children can reuse the parent's
 * condition.
 */
export function windowCondition(object: string, opts: WindowOptions, prefix = ''): string | null {
  const def = IN_SCOPE_OBJECTS.find((o) => o.name === object);
  if (!def) throw new Error(`No window rule for ${object}`);

  const created = `${prefix}CreatedDate >= ${opts.start}`;
  const withActive = () => {
    const active = opts.includeActiveOlder ? activeClause(object, prefix, opts) : null;
    return active ? [created, active] : [created];
  };
  const or = (parts: string[]) => (parts.length === 1 ? parts[0]! : `(${parts.join(' OR ')})`);

  switch (def.window) {
    case 'all':
      return null;
    case 'referenced':
      // Referenced records are added later by the missing-parent fill.
      return created;
    case 'window-or-active':
      return or(withActive());
    case 'via-parent': {
      const parent = PARENT_OF[object];
      if (!parent) throw new Error(`No parent relationship for ${object}`);
      return windowCondition(parent.object, opts, `${prefix}${parent.relationship}.`);
    }
    case 'window-active-or-contract': {
      const parts = withActive();
      if (object === 'SBQQ__Subscription__c') {
        parts.push(windowCondition('Contract', opts, `${prefix}SBQQ__Contract__r.`)!);
      }
      return or(parts);
    }
  }
}
