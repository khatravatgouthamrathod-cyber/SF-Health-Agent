/** How an object's records are selected for a run (ARCHITECTURE.md §7). */
export type WindowKind =
  | 'all' // master data: everything
  | 'window-or-active' // CreatedDate in window, or still active
  | 'via-parent' // child records mirror their parent's window
  | 'window-active-or-contract' // subscriptions and assets
  | 'referenced'; // accounts, contacts, users referenced by in-scope records

export interface InScopeObject {
  name: string;
  layer: string;
  window: WindowKind;
  /** Only present in orgs with Salesforce CPQ installed. */
  cpq?: boolean;
}

/** In-scope objects (ARCHITECTURE.md Appendix A). */
export const IN_SCOPE_OBJECTS: InScopeObject[] = [
  { name: 'Account', layer: 'Customer master', window: 'referenced' },
  { name: 'Contact', layer: 'Customer master', window: 'referenced' },
  // Users are few and needed as owners everywhere, so all are extracted.
  { name: 'User', layer: 'Cross-chain', window: 'all' },
  { name: 'Product2', layer: 'Product catalog', window: 'all' },
  { name: 'Pricebook2', layer: 'Pricing', window: 'all' },
  { name: 'PricebookEntry', layer: 'Pricing', window: 'all' },
  { name: 'SBQQ__ProductFeature__c', layer: 'Product catalog', window: 'all', cpq: true },
  { name: 'SBQQ__ProductOption__c', layer: 'Product catalog', window: 'all', cpq: true },
  { name: 'SBQQ__DiscountSchedule__c', layer: 'Pricing', window: 'all', cpq: true },
  { name: 'SBQQ__DiscountTier__c', layer: 'Pricing', window: 'all', cpq: true },
  { name: 'SBQQ__BlockPrice__c', layer: 'Pricing', window: 'all', cpq: true },
  { name: 'SBQQ__ContractedPrice__c', layer: 'Pricing', window: 'all', cpq: true },
  { name: 'SBQQ__PriceRule__c', layer: 'Pricing', window: 'all', cpq: true },
  { name: 'SBQQ__PriceCondition__c', layer: 'Pricing', window: 'all', cpq: true },
  { name: 'SBQQ__PriceAction__c', layer: 'Pricing', window: 'all', cpq: true },
  { name: 'SBQQ__ProductRule__c', layer: 'Pricing', window: 'all', cpq: true },
  { name: 'SBQQ__ErrorCondition__c', layer: 'Pricing', window: 'all', cpq: true },
  { name: 'Opportunity', layer: 'Sales', window: 'window-or-active' },
  { name: 'OpportunityLineItem', layer: 'Sales', window: 'via-parent' },
  { name: 'SBQQ__Quote__c', layer: 'Quoting', window: 'window-or-active', cpq: true },
  { name: 'SBQQ__QuoteLine__c', layer: 'Quoting', window: 'via-parent', cpq: true },
  { name: 'SBQQ__QuoteLineGroup__c', layer: 'Quoting', window: 'via-parent', cpq: true },
  // Standard (non-CPQ) quotes: added to scope by owner decision, 2 December 2026.
  { name: 'Quote', layer: 'Quoting', window: 'window-or-active' },
  { name: 'QuoteLineItem', layer: 'Quoting', window: 'via-parent' },
  { name: 'Order', layer: 'Orders', window: 'window-or-active' },
  { name: 'OrderItem', layer: 'Orders', window: 'via-parent' },
  { name: 'Contract', layer: 'Contracts & subscriptions', window: 'window-or-active' },
  {
    name: 'SBQQ__Subscription__c',
    layer: 'Contracts & subscriptions',
    window: 'window-active-or-contract',
    cpq: true,
  },
  { name: 'Asset', layer: 'Assets', window: 'window-active-or-contract' },
];

/** Status fields whose values in use seed the client's statusMap (§6.2). */
export const STATUS_FIELDS: { object: string; field: string }[] = [
  { object: 'Opportunity', field: 'StageName' },
  { object: 'SBQQ__Quote__c', field: 'SBQQ__Status__c' },
  { object: 'Quote', field: 'Status' },
  { object: 'Order', field: 'Status' },
  { object: 'Contract', field: 'Status' },
  { object: 'Asset', field: 'Status' },
];
