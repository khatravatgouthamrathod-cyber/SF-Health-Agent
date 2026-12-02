# RCA-Readiness Requirements: Draft for Owner Review

**Status:** DRAFT. Not approved for scoring. Each requirement and proposed check needs owner sign-off before it is turned into a rule.
**Prepared:** 2 December 2026
**Scope:** Salesforce CPQ (SBQQ managed package) + Sales Cloud source org, migrating to Salesforce Revenue Cloud Advanced (RCA). RCA was earlier called Revenue Lifecycle Management (RLM). Salesforce docs now also say "Revenue Management" and, in some places, "Agentforce Revenue Management".

---

## 0. How this was produced

### Sources, in order of authority

| ID | Source | Version / date seen | How it was read |
|---|---|---|---|
| **DG** | *Revenue Management Developer Guide* (PDF) `https://resources.docs.salesforce.com/264/latest/en-us/sfdc/pdf/revenue_lifecycle_management_dev_guide.pdf` (HTML equivalent: `https://developer.salesforce.com/docs/revenue/revenue-management/guide/`) | **Version 68.0, Winter '27, last updated 23 Oct 2026** | Full text, downloaded and searched |
| **OR** | *Object Reference for the Salesforce Platform* (PDF) `https://resources.docs.salesforce.com/264/latest/en-us/sfdc/pdf/object_reference.pdf` (HTML: `https://developer.salesforce.com/docs/atlas.en-us.object_reference.meta/object_reference/`) | **Version 68.0, Winter '27, last updated 6 Nov 2026** | Full text, downloaded and searched |
| **H-xx** | help.salesforce.com articles (listed below) | Current as of Dec 2026 | **Search-engine snippets only.** The help site renders in JavaScript and our fetch tools got an empty "Sorry to interrupt / CSS Error" page. Treat these as official but only partly read. |
| **KB** | Knowledge Article 004576665, "Amend, Renew & Cancel Assets in Revenue Cloud for migrated and manually created Assets" `https://help.salesforce.com/s/articleView?id=004576665&language=en_US&type=1` | Published 12 Mar 2026 | Full text fetched |
| **TH** | Trailhead modules (Revenue Cloud product catalog, pricing, asset lifecycle; CPQ Admin cert maintenance Spring '26) | Current | Full text fetched |
| **SF** | salesforce.com marketing pages: `https://www.salesforce.com/sales/cpq/end-of-life/`, `https://www.salesforce.com/sales/cpq/migrations/` | Current | Full text fetched |
| **NON-OFFICIAL** | Partner and consultant blogs (kugamon.com, flosum.com, clonepartner.com, thecloudupdate.co, etc.) | various | Used **only** to corroborate. Marked wherever relied on. |

Help articles cited (all search-snippet only):

- H-01 Migrate to Revenue Cloud: `https://help.salesforce.com/s/articleView?language=en_US&id=ind.rev_data_migration.htm&type=5`
- H-02 Data Dependencies Based on Source System: `https://help.salesforce.com/s/articleView?id=ind.rev_data_migration_scenarios.htm&language=en_US&type=5`
- H-03 Transactional Data Migration Scope and Approaches: `https://help.salesforce.com/s/articleView?id=ind.rev_migration_transaction_data_scope_approaches.htm&language=en_US&type=5`
- H-04 Migrate Asset Data to Revenue Management: `https://help.salesforce.com/s/articleView?id=ind.rev_asset_migration.htm&language=en_US&type=5`
- H-05 Create Orders and Related Records (asset migration): `https://help.salesforce.com/s/articleView?id=ind.rev_asset_migration_orders_related_records.htm&language=en_US&type=5`
- H-06 Key Differences Between Revenue Management and Salesforce CPQ: `https://help.salesforce.com/s/articleView?language=en_US&id=ind.rev_migration_revenue_differences_from_cpq.htm&type=5`
- H-07 Ramp Deals in Revenue Cloud: `https://help.salesforce.com/s/articleView?language=en_US&id=ind.qocal_ramp_deals_complex_long_term_multiple_products.htm&type=5`
- H-08 Considerations for Ramp Deals: `https://help.salesforce.com/s/articleView?language=en_US&id=ind.qocal_considerations_ramp_deals.htm&type=5`
- H-09 Product Catalog Management Limits: `https://help.salesforce.com/s/articleView?id=sf.product_catalog_product_catalog_management_limits.htm&language=en_US&type=5`
- H-10 Customize Your Procedure Plans With Apex Hooks: `https://help.salesforce.com/s/articleView?language=en_US&id=ind.pricing_customize_pricing_procedures_with_apex_hooks.htm&type=5`
- H-11 Coexistence of Revenue Management with Other Salesforce Products: `https://help.salesforce.com/s/articleView?id=ind.rev_cloud_coexistence.htm&language=en_US&type=5`
- H-12 Amending, Renewing, and Canceling Assets: `https://help.salesforce.com/s/articleView?id=sf.qocal_manage_assets_in_revenue_lifecycle_management.htm&language=en_US&type=5`
- H-13 Contracts in Revenue Cloud / Manage Contract Prices or Discounts Manually: `https://help.salesforce.com/s/articleView?language=en_US&id=ind.qocal_manage_contracts_in_revenue_lifecycle_management.htm&type=5`, `https://help.salesforce.com/s/articleView?id=sf.qocal_create_contract_prices_or_discounts_manually.htm&language=en_US&type=5`
- H-14 Calculate Volume or Tiered Discounts with Cumulative Pricing: `https://help.salesforce.com/s/articleView?id=ind.pricing_calculate_volume_or_tiered_discounts_with_cumulative_pricing.htm&language=en_US&type=5`
- H-15 Map the Custom Field in Sales Transaction Context Definition: `https://help.salesforce.com/s/articleView?id=ind.revenue_promotions_map_field_sales_transaction_context.htm&language=en_US&type=5`; Create Custom Fields and Add Custom Attributes: `https://help.salesforce.com/s/articleView?id=ind.qocal_create_custom_fields.htm&language=en_US`
- H-16 Revenue Cloud release notes, Winter '27 (release 264): `https://help.salesforce.com/s/articleView?id=release-notes.rn_revenue.htm&release=264&type=5`
- H-17 Automate Asset Creation from Orders: `https://help.salesforce.com/s/articleView?id=qocal_automate_creation_and_update_of_assets.htm&language=en_US&type=5`
- H-18 Functional Area and Feature Availability in Revenue Cloud Licenses: `https://help.salesforce.com/s/articleView?id=ind.revenue_licenses_areas_and_features.htm&type=5` (linked from Trailhead, not read)

Trailhead pages fetched:

- TH-1 Build a simple product: `https://trailhead.salesforce.com/content/learn/modules/product-catalog-management-with-revenue-cloud/build-a-simple-product`
- TH-2 Explore Salesforce Pricing: `https://trailhead.salesforce.com/content/learn/modules/price-management-with-revenue-cloud/explore-salesforce-pricing`
- TH-3 Pricing procedure with List Price element: `https://trailhead.salesforce.com/content/learn/modules/price-management-with-revenue-cloud/create-a-pricing-procedure-with-the-list-price-element`
- TH-4 Manage customer asset amendments: `https://trailhead.salesforce.com/content/learn/modules/asset-lifecycle-management-with-revenue-cloud/manage-customer-asset-amendments`
- TH-5 CPQ Admin cert maintenance Spring '26: `https://trailhead.salesforce.com/content/learn/modules/cpq-administrator-certification-maintenance-spring-26/maintain-your-cpq-administrator-certification-for-spring-26`

### Caveats

1. **Help articles were not read in full.** Every H-xx claim comes from search-result excerpts. Where a check depends on exact help-article wording, its confidence is capped at Medium unless DG, OR or KB says the same thing.
2. **Salesforce has published no official SBQQ-to-RCA object or field mapping table that we could find.** The object mappings in section 1 are inferred from each RCA object's documented purpose in DG and OR. Several non-official sources agree with them. Each mapping row shows its confidence.
3. **CPQ (SBQQ) field API names** come from the standard SBQQ package schema. CPQ docs have been reorganised and some pages are gone (non-official: kugamon "Salesforce CPQ Documentation Is Gone"). **Before coding any rule, confirm each SBQQ field with a describe call on the source org.**
4. **"Required" below means the field is createable and not nillable and has no default on create, as listed in OR or DG**, or the doc says "Required." Some OR entries are visibly garbled. For example, OR lists `QuoteLineItem.EndDate` as a picklist and `AssetStatePeriod.PriceRevisionPolicy` as non-nillable. Those cases are flagged.
5. **Number precision and scale** for standard fields (Quantity, UnitPrice, Discount) are **not given in OR or DG**. They list only types (double, currency, percent). Take precision, scale and text length from a describe of the *target* RCA org at runtime. Do not hard-code them from this document.
6. **RCA changes every release.** Items marked **[VERSION-SENSITIVE]** differ between documents or releases.

---

## 1. RCA data model relevant to CPQ migration, and CPQ-to-RCA object mapping

Confidence key for mappings: **H** = an official doc states the mapping. **M** = inferred from the target object's official definition, usually with non-official sources agreeing. **L** = community or unclear.

### 1.1 Products and catalog

| RCA object | Official definition (DG/OR) | CPQ / Sales Cloud source | Map conf. | Notes |
|---|---|---|---|---|
| Product2 | Standard product. `Type` (Base, Bundle, Set) drives read-only `ProductClass` (Bundle, Set, Simple, VariationParent, Variation). `BasedOnId` links to a ProductClassification (TH-1). `ConfigureDuringSale` (Allowed / NotAllowed). OR p.~4523 | Product2 (same record). SBQQ fields drop off. | H (same object) | SBQQ product fields such as `SBQQ__SubscriptionPricing__c`, `SBQQ__SubscriptionType__c`, `SBQQ__PricingMethod__c` and `SBQQ__ConfigurationType__c` have no RCA field. Their meaning moves to PSM, Type and pricing procedures. |
| ProductSellingModel (PSM) | "Defines one method by which a product can be sold; for example, as a one-time sale, an evergreen subscription, or a termed subscription... A product can have multiple product selling models." DG p.685 | Derived from Product2 `SBQQ__SubscriptionType__c` (One-time / Renewable / Evergreen / Renewable-Evergreen), `SBQQ__SubscriptionTerm__c`, and the org's CPQ Subscription Term Unit setting | M | There is no CPQ object for this. PSMs are a small set of reference records that the migration has to create. |
| ProductSellingModelOption (PSMO) | "A junction object between Product Selling Model and Product2." DG p.688 | One row per (Product2, derived PSM) | M | Must exist before a PricebookEntry can use that PSM (DG p.46). |
| ProductCatalog / ProductCategory / ProductCategoryProduct | Catalog, category (with `CatalogId`), product-to-category junction. OR | Product2.Family or custom categorisation. No CPQ object. | L | Products must be in a category to show in a catalog (TH-1, DG deployment tables). |
| ProductClassification, AttributeDefinition, ProductAttributeDefinition, AttributePicklist(Value) | Attribute-based product modeling. DG §Product Catalog Management | `SBQQ__ConfigurationAttribute__c` (configuration attributes on bundles); SKU-variant product families | M | H-06 (snippet): "Salesforce CPQ is SKU-based with bundle and option hierarchy, while Revenue Management uses an attribute-based design." |
| ProductRelatedComponent (PRC) | "A product that is included in a product bundle, a set, or a product and an add-on." Fields: ParentProductId, ChildProductId, ProductRelationshipTypeId, ProductComponentGroupId, Quantity, MinQuantity, MaxQuantity, IsComponentRequired, IsDefaultComponent, IsQuantityEditable, DoesBundlePriceIncludeChild, QuantityScaleMethod, ChildSellingModelId, ParentSellingModelId, Sequence. OR p.~4576 | `SBQQ__ProductOption__c` (`SBQQ__ConfiguredSKU__c` maps to Parent, `SBQQ__OptionalSKU__c` to Child, `SBQQ__Quantity__c`, `SBQQ__MinQuantity__c`, `SBQQ__MaxQuantity__c`, `SBQQ__Required__c`, `SBQQ__Selected__c`, `SBQQ__Bundled__c`, `SBQQ__QuantityEditable__c`, `SBQQ__Number__c`) | M | Non-official sources agree. ChildProductRole / ParentProductRole values: BundleComponent / SetComponent / AddOnComponent, and Bundle / Set / AddOn. |
| ProductComponentGroup | Group of components in a bundle. `Name` (max 255), `ParentProductId` required; `MinBundleComponents`, `MaxBundleComponents`, Sequence; supports nested groups. OR p.~4550 | `SBQQ__ProductFeature__c` (`SBQQ__MinOptionCount__c`, `SBQQ__MaxOptionCount__c`, `SBQQ__Number__c`) | M | |
| ProductRelationshipType | Defines relationship between two items (MainProductRoleCat Bundle/Set/AddOn; AssociatedProductRoleCat). OR | none (reference data) | — | |
| ProductConfigurationRule / CML constraint models (Product Configurator) | Constraint-based configurator. DG deployment tables | `SBQQ__ProductRule__c`, `SBQQ__ErrorCondition__c`, `SBQQ__ProductAction__c`, `SBQQ__OptionConstraint__c`, `SBQQ__ConfigurationRule__c` | M (rebuild) | H-06 (snippet): CPQ uses a "rules-based product configurator", RCA a "constraint-based configurator". This is a redesign, not a data load. |
| ProductRampSegment | Product-level ramp segment definition: ProductId, ProductSellingModelId (required), SegmentType (Custom / FreeTrial / Yearly), TrialDuration. DG p.~(PCM) | `SBQQ__Dimension__c` (MDQ price dimensions) | M | See section 4. |

### 1.2 Pricing

| RCA object | Official definition | CPQ source | Map conf. | Notes |
|---|---|---|---|---|
| Pricebook2 | Standard / custom price books. `Name` required; IsActive; ValidFrom/ValidTo. DG p.660 | Pricebook2 (same) | H | DG p.46: "Salesforce Pricing doesn't consider the Active status of a price book when fetching the values. Also, it doesn't consider the validity date ranges of a price book." |
| PricebookEntry (PBE) | Required: Pricebook2Id, Product2Id, UnitPrice. Optional reference `ProductSellingModelId`. "You must load the standard price for a product before you're permitted to load its custom prices." DG p.662-665 | PricebookEntry (same). RCA needs **one PBE per (product, price book, currency, PSM)**. | H (object) / M (one-per-PSM) | DG p.46: "Product and product selling model must be a part of the product selling model option before you create values in a price book entry." The PBE decision table inputs are Product, Price Book and Product Selling Model (TH-3). DG p.46: "The IsActive field of a price book entry ... [isn't] considered for resolution." |
| PriceAdjustmentSchedule (PAS) | "A series of tiered discounts based on the number of items purchased." `AdjustmentMethod` Range / Slab (default Range); `ScheduleType` Attribute / Bundle / Custom / Term / Volume (default Volume); EffectiveFrom/To; Pricebook2Id; IsActive. DG p.655 | `SBQQ__DiscountSchedule__c` (`SBQQ__Type__c` Range/Slab, `SBQQ__DiscountUnit__c`, term vs volume schedules) | M | Non-official sources agree ("Discount schedules become price adjustment schedules"). DG p.46: "If you edit or delete an active price adjustment schedule, an error is thrown." |
| PriceAdjustmentTier (PAT) | Required: PriceAdjustmentScheduleId, LowerBound (double, "must be a positive integer and less than or equal to the upper bound"), TierType (AdjustmentAmount / AdjustmentPercentage / OverrideAmount), TierValue. UpperBound optional on the last tier, "Not inclusive". **"Tiers can't overlap, and no gaps are allowed between tiers."** Optional Product2Id, ProductSellingModelId. DG p.657-660; OR | `SBQQ__DiscountTier__c` (`SBQQ__Schedule__c`, `SBQQ__LowerBound__c`, `SBQQ__UpperBound__c`, `SBQQ__Discount__c`, `SBQQ__DiscountAmount__c`, `SBQQ__Price__c`) | M | DG p.46: tier, ABA and BBA EffectiveFrom/To "must be within the EffectiveFrom and EffectiveTo field values" of the schedule. |
| AttributeBasedAdjustment (+ AttributeBasedAdjRule, AttributeAdjustmentCondition) | Required: AdjustmentType (Amount / Override / Percentage), AdjustmentValue, AttributeBasedAdjRuleId, EffectiveFrom, PriceAdjustmentScheduleId, ProductId. DG p.~639 | CPQ price rules keyed on configuration-attribute values (partial) | L | No CPQ object equivalent. Comes from price-rule redesign. |
| BundleBasedAdjustment | Required: AdjustmentType, AdjustmentValue, EffectiveFrom, ParentProductId, PriceAdjustmentScheduleId, ProductId, RootBundleId. DG p.~645 | Option-level price overrides in bundles (`SBQQ__ProductOption__c.SBQQ__UnitPrice__c`, `SBQQ__DiscountAmount__c`, `SBQQ__Discount__c`) | L/M | |
| PriceBookEntryDerivedPrice | "Price of a product that's derived from another source such as a product or an asset." DG p.665 | Percent-of-Total products (`SBQQ__SubscriptionPricing__c`='Percent Of Total', `SBQQ__PercentOfTotalBase__c` etc.) | M | Trailhead "Implement Derived Pricing" (not fetched) |
| ContractItemPrice (CIP) | "Price of a product on the contract." Required: **ContractId**, ItemId (polymorphic to **Product2 or ProductCategory**), **StartDate**. Optional: Price, DiscountType (AdjustmentAmount / AdjustmentPercentage), DiscountValue, EndDate, ProductSellingModelId. DG p.650 | `SBQQ__ContractedPrice__c` (`SBQQ__Account__c`, `SBQQ__Contract__c`, `SBQQ__Product__c`, `SBQQ__Price__c`, `SBQQ__Discount__c`, `SBQQ__EffectiveDate__c`, `SBQQ__ExpirationDate__c`, `SBQQ__FilterField__c`/`SBQQ__FilterValue__c`, `SBQQ__DiscountSchedule__c`) | M | H-13 (snippet): contract pricing uses "contract item prices and adjustment schedules"; volume tiers can be attached to a CIP (release-note 254). Non-official sources agree. |
| CostBook / CostBookEntry | Listed in DG Salesforce Pricing deployment table | Cost-plus pricing (`SBQQ__PricingMethod__c`='Cost', `SBQQ__Cost__c`) | L | Exists in DG, but we did not confirm it is used for cost-plus list pricing. |
| PricingProcedure / Procedure Plan / Decision Tables / Context Definitions (metadata) | Server-side pricing engine | `SBQQ__PriceRule__c`, `SBQQ__PriceCondition__c`, `SBQQ__PriceAction__c`, `SBQQ__LookupQuery__c`, `SBQQ__SummaryVariable__c`, `SBQQ__CustomScript__c` (QCP) | M (rebuild) | H-06 (snippet): "browser-side, rules-based pricing engine with sequential execution" in CPQ vs "server-side ... waterfall-based execution" in RCA. |

### 1.3 Quoting

| RCA object | Official definition | CPQ source | Map conf. | Notes |
|---|---|---|---|---|
| Quote | Standard Quote. Required on create: **Name** (OR: "Limit: 225 characters"; probably a typo for 255, check describe), **OpportunityId** (OR lists it Create, not Nillable). Status options: --None--, Draft, Needs Review, In Review, Approved, Rejected, Presented, Accepted, Denied. OR p.~4762 | `SBQQ__Quote__c` (`SBQQ__Account__c`, `SBQQ__Opportunity2__c`, `SBQQ__PriceBook__c`, `SBQQ__Status__c`, `SBQQ__Type__c`, `SBQQ__StartDate__c`, `SBQQ__EndDate__c`, `SBQQ__SubscriptionTerm__c`, `SBQQ__Primary__c`) | M | Non-official agree. **[VERSION-SENSITIVE]** H-16 (Winter '27) says "create quotes with less data entry". We did not confirm whether OpportunityId is still required in RCA quoting. |
| QuoteLineItem (QLI) | Required on create: **QuoteId, PricebookEntryId, Quantity (double), UnitPrice (currency)**; Product2Id (OR wording "Required", but in API 39+ it is derived from PBE). Discount is percent "Editable number from 0 to 100". Description "Limit: 225 characters." RCA fields: ProductSellingModelId, SellingModelType (Evergreen / OneTime / TermDefined), StartDate, EndDate, SubscriptionTerm, SubscriptionTermUnit (Annual / Months), PricingTermUnit (Annual / Months), PeriodBoundary, PeriodBoundaryDay (1-31), BillingFrequency (Annual / Monthly), Status (In Progress / Pending / Approved / Rejected), SegmentType (Custom / FreeTrial / Prorated / Yearly), RampIdentifier, SegmentIdentifier, QuoteLineGroupId, QuoteActionId. "You can indicate a subscription's length by using either StartDate and EndDate, or by using StartDate and SubscriptionTerm. If you provide a value for both ..., EndDate is used." OR p.4790+ | `SBQQ__QuoteLine__c` | M | Non-official: "SBQQ__QuoteLine__c maps to QuoteLineItem; ... no guaranteed equivalent for custom fields". OR also says the QLI currency must match the PBE currency when the quote has a price book. |
| QuoteLineGroup | "Stores the group information for line items in a quote." DG p.~(TM) | `SBQQ__QuoteLineGroup__c` | M | |
| QuoteAction | Business action for a quote (Add / Amend / Renew / Cancel ...) | `SBQQ__Quote__c.SBQQ__Type__c` (Quote / Amendment / Renewal) | L | |
| Ramp deals (QLI segments via RampIdentifier / SegmentIdentifier / SegmentType; group ramps via QuoteLineGroup) | H-07/H-08 | MDQ segmented lines (`SBQQ__Dimension__c`, `SBQQ__SegmentIndex__c`, `SBQQ__SegmentKey__c`, `SBQQ__SegmentLabel__c`) | M | See section 4. |

### 1.4 Orders

| RCA object | Official definition | CPQ source | Map conf. | Notes |
|---|---|---|---|---|
| Order | Required: **AccountId** ("Required"), **EffectiveDate** (label Order Start Date), **Status**, OwnerId (defaulted), **Pricebook2Id** ("Required", defaulted on create). StatusCode: Draft / Activated / **Superseded** (RCA only, API 64+). OR p.~3905 | Order (same) with SBQQ fields (`SBQQ__Quote__c`, `SBQQ__Contracted__c`) | H (same) | H-05: for asset migration, "the initial-sale order ... needs an AccountId and it should be the same as the AccountId of the related asset"; "BillToContactId should be the same as the ContactId of the related asset"; "EffectiveDate must be the same as the LifecycleStartDate of the related asset". |
| OrderItem | Required: **OrderId, PricebookEntryId, Quantity, UnitPrice**. QuoteLineItemId: "the quote line item's QuoteId must match the QuoteId for the order product's parent order". OriginalOrderItemId: "Required if isReductionOrder on the parent order is true". PricingTransactionType: AmendmentAtLastNegotiatedPrice, AmendmentStartingFromListPrice, Cancellation, NewSale, RenewalAtLastNegotiatedPrice, ... Currency decimals must match currency. OR p.~3964 | OrderItem (same) with SBQQ fields (`SBQQ__QuoteLine__c`, `SBQQ__Subscription__c`, `SBQQ__ContractAction__c`, `SBQQ__ChargeType__c`, `SBQQ__RequiredBy__c`) | H (same) | H-05 for migration: "EndDate ... end date of the asset in the Date only format. The EndDate can't be null"; "ServiceDate is the start date of the asset in the Date only format. If it's not provided, the effective date of the related order is used"; "PricingTermCount is the length of asset subscription for a termed asset". |
| OrderAction | Type: Add / Amend / Cancel / No Change / Renew / Transfer (Transfer API 65+). OR | `OrderItem.SBQQ__ContractAction__c` | M | H-05: "The SourceAssetId can't be null for amendment, renewal, and cancellation orders." |
| OrderItemRelationship | Bundle parent/child links on orders (H-05 lists it among records created) | `OrderItem.SBQQ__RequiredBy__c` | M | |
| AppUsageAssignment | "Provides application context for a record ... a Revenue Lifecycle Management order has a related RevenueLifecycleManagement AppUsageAssignment, so Salesforce knows it can create assets for that order." RecordId refers to Order (58+), Asset/Contract/Quote (59+). OR p.726 | none. Must be **created on load**. | H | This is a load-side requirement, not a source-data check (see Open Questions). |

### 1.5 Assets and contracts

| RCA object | Official definition | CPQ source | Map conf. | Notes |
|---|---|---|---|---|
| Asset | Required: **Name**, and **AccountId or ContactId**. `HasLifecycleManagement`: "You can't switch an asset to a lifecycle-managed asset or the reverse. This field is system populated." LifecycleStartDate and LifecycleEndDate are system-derived from asset state periods. LifecycleEndDate is empty for evergreen. OR p.~740 | `SBQQ__Subscription__c` (recurring) and CPQ `Asset` (one-time / assetized products) | M | H-06 and non-official sources: CPQ "uses a Subscription custom object with contract-based amendments and renewals" vs RCA "asset-based amendments, renewals and cancellations". |
| AssetStatePeriod (ASP) | "A time span when an asset has the same quantity, amount, and monthly recurring revenue (MRR). An asset has as many asset state periods as there are changes to it (asset actions)." Required (non-nillable, createable): **AssetId, StartDate (dateTime), Quantity, Amount, Mrr** (and PriceRevisionPolicy per OR, likely a doc error). EndDate nillable: "On an asset that is an evergreen subscription, the last asset state period has no end date." Ramp fields (RampIdentifier, SegmentIdentifier, SegmentType Custom / Free Trial / Yearly). OR p.~795 | Derived from the SBQQ__Subscription__c chain (original + revisions via `SBQQ__RevisedSubscription__c`) and segment rows | M | Non-overlap is **implied** by the definition, not stated. |
| AssetAction | "A change made to a lifecycle-managed asset. The fields can't be edited." Supported calls are read-only (no create). CategoryEnum: Cancellations, Cross-Sells, Downgrades, Downsells, Initial Sale, Other, Renewals, Swaps, Terms And Conditions Changes, Transfers, Upgrades, Upsells. Type: Cancel / Change / Convert / Generate. OR p.~757 | CPQ amendment / renewal history | M | Records come only from the RCA asset APIs or order activation. They cannot be inserted directly. |
| AssetActionSource | "An optional way to record what transactions caused changes"; read-only calls; links to OrderItem (BillingReference) or external transaction (ExternalReference). OR | OrderItem / SBQQ__QuoteLine__c that produced the subscription | M | KB 004576665: Total Initial Sale Amount and Total Quantity must be populated for ARC to work on migrated assets. |
| AssetContractRelationship | Named in KB 004576665 as required "if contract is associated to an Order" | `SBQQ__Subscription__c.SBQQ__Contract__c` | M | |
| Contract | Required: **AccountId**. RCA adds a source-quote link (API 64+). OR p.~1581 | Contract (same) with SBQQ fields (`SBQQ__Quote__c`, `SBQQ__Opportunity__c`, `SBQQ__RenewalForecast__c`, `SBQQ__RenewalQuoted__c`) | H (same) | In RCA, contracts and assets are the lifecycle records of record (H-06 snippet). |

---

## 2. Field-level requirements on key target objects

"Req" = required on create (createable and not nillable, no default) or doc says "Required". Lengths and precision are given only where the docs state them. **Everything else comes from target-org describe.**

### 2.1 ProductSellingModel (DG p.685; OR p.4601-4602)

| Field | Type | Req | Values / rules |
|---|---|---|---|
| Name | string | Yes | |
| SellingModelType | restricted picklist | Defaulted (OneTime) | **OneTime, TermDefined, Evergreen** |
| PricingTerm | int | No | "If the selling model is one-time, this field must be null." |
| PricingTermUnit | restricted picklist | No | "If the selling model is one-time, this field must be null." **[VERSION-SENSITIVE]** OR v68: **Annual (UI: Years), Months**. DG v68: **Months, Quarterly, Semi-Annual, Annual**. |
| Status | restricted picklist | Defaulted (Draft) | Active, Draft, Inactive. Active/Inactive: only Name and Status editable; can't go back to Draft; can't be deleted (OR; DG p.46) |

### 2.2 ProductSellingModelOption (DG p.688)

Product2Id (Req), ProductSellingModelId (Req), IsDefault (only one default per product; "requires Industries EPC"), Minimum, Maximum, Increment (int, nillable), ProrationPolicyId (optional).

### 2.3 PricebookEntry (DG p.662-665)

| Field | Type | Req | Rules |
|---|---|---|---|
| Pricebook2Id | reference | Yes | can't change after create |
| Product2Id | reference | Yes | can't change after create |
| UnitPrice | currency | Yes | only if UseStandardPrice = false |
| ProductSellingModelId | reference | No (API) | Product+PSM must already be in a PSMO (DG p.46). Business-required for RCA list-price lookup (TH-3). |
| UseStandardPrice | boolean | default false | must be true for standard price book entries |
| CurrencyIsoCode | restricted picklist | defaulted | one PBE per price/currency combination. Standard price must exist before custom prices. |

### 2.4 PriceAdjustmentSchedule / PriceAdjustmentTier (DG p.655-660)

- PAS: Name (Req), AdjustmentMethod Range / Slab, ScheduleType Attribute / Bundle / Custom / Term / Volume, EffectiveFrom/To (dateTime), Pricebook2Id, IsActive.
- PAT: PriceAdjustmentScheduleId (Req), LowerBound (Req, double, positive integer, <= UpperBound), UpperBound (exclusive; optional on last tier), TierType (Req; AdjustmentAmount / AdjustmentPercentage / OverrideAmount), TierValue (Req, double), Product2Id, ProductSellingModelId (optional), PricingTermUnit (Annual / Months, not considered for resolution). **No overlaps and no gaps.** Tier dates must sit inside the schedule's dates.

### 2.5 ContractItemPrice (DG p.650)

ContractId (Req), ItemId (Req, Product2 or ProductCategory), StartDate (Req, dateTime), Price (currency, optional), DiscountType (AdjustmentAmount / AdjustmentPercentage), DiscountValue, EndDate, ProductSellingModelId.

### 2.6 Quote / QuoteLineItem (OR p.4762, 4790+)

- Quote: Name (Req, "225 characters"), OpportunityId (Req per OR), Status values listed in 1.3, Pricebook2Id (optional). QLI currency must match PBE currency.
- QLI: QuoteId, PricebookEntryId, Quantity (double), UnitPrice (currency) all Req. Discount percent 0-100. DiscountAmount currency. Description 225 chars. SellingModelType OneTime / TermDefined / Evergreen. SubscriptionTermUnit and PricingTermUnit Annual / Months. PeriodBoundaryDay int 1-31 ("Required when PeriodBoundary is DayOfPeriod"). BillingFrequency Annual / Monthly. Status In Progress / Pending / Approved / Rejected. SegmentType Custom / FreeTrial / Prorated / Yearly.
- **Numeric precision and scale for Quantity, UnitPrice and Discount: not documented. Use describe.**

### 2.7 Order / OrderItem / OrderAction (OR p.~3905, ~3964)

- Order: AccountId (Req), EffectiveDate (Req), Status (Req; restricted picklist mapped to StatusCode Draft / Activated / Superseded), Pricebook2Id (Req), BillToContactId (asset migration: must equal asset ContactId, H-05).
- OrderItem: OrderId, PricebookEntryId, Quantity, UnitPrice (Req). OriginalOrderItemId required on reduction orders. Reference to QLI must be on the same quote as the parent order. Currency decimals rule. BillingFrequency2 Annual / Monthly.
- OrderAction: Type Add / Amend / Cancel / No Change / Renew / Transfer. SourceAssetId not null for amend / renew / cancel orders (H-05).

### 2.8 Asset / AssetStatePeriod (OR p.~740, ~795; KB 004576665)

- Asset: Name (Req), AccountId or ContactId (Req). HasLifecycleManagement can't be toggled. Lifecycle dates derived. LifecycleEndDate null for one-time and evergreen (KB). "Lifecycle Start date ... in 24hr increments" (KB; meaning not fully clear, see Open Questions).
- AssetStatePeriod: AssetId, StartDate (dateTime), Quantity (double), Amount (currency), Mrr (currency) all non-nillable. EndDate nillable only for the final period of an evergreen asset.

---

## 3. Business constraints RCA imposes that CPQ data may violate

| # | Constraint | Source | Conf. |
|---|---|---|---|
| C1 | Each sellable product needs a PSM linked through a PSMO, and a PBE that carries that PSM. The PBE decision table keys on Product + Price Book + PSM. | DG p.46 (PSMO before PBE); TH-1 (Add Standard Price with a PSM); TH-3 (PBE DT inputs) | High (PSMO before PBE) / Medium (every sellable product must have PSM-bearing PBE) |
| C2 | Standard price must exist before custom price-book prices. | DG p.665; TH-2 | High |
| C3 | One-time PSMs must have null PricingTerm and PricingTermUnit. Term units are limited to the documented picklist. | DG p.685; OR | High |
| C4 | Discount tiers: LowerBound positive integer, <= UpperBound, UpperBound exclusive, no overlap, no gaps. Tier dates inside the schedule window. | DG p.46, p.658-660 | High |
| C5 | QLI discount percent is 0-100. | OR QLI | High |
| C6 | Subscription line length comes from StartDate + EndDate or StartDate + SubscriptionTerm. Termed assets need end dates. Evergreen and one-time assets have no lifecycle end date. | OR QLI; H-05; KB | High (KB/OR) |
| C7 | Asset migration paths: **(1) recommended: create, backdate and activate historical initial-sale orders**, so assets are generated through standard flows. **(2) alternative: create assets directly**, only when order history can't be recreated. | H-04 | Medium (snippet) |
| C8 | **"You can backdate only initial-sale orders. You can't backdate amendments, renewals, and cancellations."** **[VERSION-SENSITIVE]**: Winter '27 release notes (H-16 snippet plus non-official summaries) describe backdated amend / renew / cancel "on or after the asset's lifecycle start". | H-04/H-05 snippet vs H-16 | Medium |
| C9 | Migration order rules: Order.AccountId = asset AccountId; Order.BillToContactId = asset ContactId; Order.EffectiveDate = asset LifecycleStartDate; OrderItem.EndDate not null (termed); ServiceDate = asset start; OrderAction.SourceAssetId not null on amend / renew / cancel orders. | H-05 | Medium (snippet) |
| C10 | For ARC on migrated or manually created assets: ASP, AssetActionSource and AssetContractRelationship records must exist. Lifecycle End Date is null for one-time and evergreen. AssetActionSource Total Initial Sale Amount and Total Quantity are populated. Lifecycle start "in 24hr increments". | KB 004576665 | High |
| C11 | Lifecycle management can't be switched on for an existing asset. Existing non-lifecycle Assets (Sales Cloud or CPQ) can't be converted in place. | OR Asset.HasLifecycleManagement | High |
| C12 | AssetAction and AssetActionSource can't be created through the sObject API. They come from order activation or the asset lifecycle APIs (e.g. "Generate a Lifecycle-Managed Asset", Connect REST). | OR (supported calls); `https://developer.salesforce.com/docs/platform/connect-rest-api/guide/features_asset_lifecycle_create_examples` (search result) | High (OR) |
| C13 | Rollback "isn't supported for legacy assets"; only future-dated transactions; amendment and renewal only. | DG p.1490 | High |
| C14 | ARC limits: you can't start a transaction earlier than an existing future-dated one; "you can't reduce the quantity to less than the original asset quantity" (snippet). | H-12 | Low-Medium (snippet wording unclear) |
| C15 | Ramp deals: up to 10 segments per line; group ramps up to 12 segments; no nested groups in group ramps; can't mix group and line ramps on one quote/order; can't add or delete ramps on amendments; line start/end dates fixed after segments saved; ramped lines UTC/GMT only. | H-08 (snippet) | Medium **[VERSION-SENSITIVE]** |
| C16 | Catalog limits: 200 dynamic attributes per product; 10,000 products per classification; 3 classification levels with 5 children each; bundle up to 200 components; nesting up to 3 levels (root, child group, nested group); 600 attribute overrides; 10 product-component and 10 group-component overrides. | H-09 (snippet) | Medium **[VERSION-SENSITIVE]**: non-official reports say Winter '27 raised nesting to 5 levels |
| C17 | Max line items per quote/order: 15,000 (Winter '27). | H-16 (snippet) | Medium **[VERSION-SENSITIVE]** |
| C18 | Contract item prices need a Contract and a start date, and apply to a Product2 or ProductCategory. | DG p.650 | High |
| C19 | Multi-currency: QLI currency must match PBE currency (quote with price book). | OR QLI | High |
| C20 | Custom fields that must flow quote to order to asset need context-definition mappings (QuoteEntitiesMapping / OrderEntitiesMapping). Unmapped fields can cause pricing-procedure errors. | H-15 (snippet) | Medium |
| C21 | RCA orders need an AppUsageAssignment (RevenueLifecycleManagement) so assets can be created. | OR AppUsageAssignment; DG deployment table; DG composite samples | High (definition) |
| C22 | Product and pricing configuration must be completed **before** transactional data is migrated. | TH-5 | High |
| C23 | Coexistence: CPQ and RCA can run in one org with RCA licenses. Billing in Revenue Management is disabled while CPQ/Billing are provisioned. | H-11 (snippet); non-official | Low-Medium |

---

## 4. CPQ features with no direct or only partial RCA equivalent

| CPQ feature | RCA counterpart | Fit | Source | Conf. |
|---|---|---|---|---|
| Price rules, summary variables, lookup tables | Pricing procedures, pricing elements, decision tables | Rebuild | H-06 (snippet); non-official: "anything that is a rule is a rebuild" | Medium |
| Product rules (validation / alert / selection / filter), option constraints | Constraint-based configurator (CML), configuration rules | Rebuild | H-06 (snippet) | Medium |
| Quote Calculator Plugin (QCP) / Custom Scripts (`SBQQ__CustomScript__c`) | Apex pre/post hooks in procedure plans | Partial. An IdeaExchange post says QCP-like full-context offload is not supported. | H-10; ideas.salesforce.com | Medium |
| MDQ (segmented quote lines, price dimensions) | Ramp deals (lines and groups), ProductRampSegment | Partial: 10 segments per line, 12 group segments, segment types Custom / FreeTrial / Yearly (QLI also Prorated) | H-07, H-08; DG ProductRampSegment | Medium |
| Block pricing (`SBQQ__BlockPrice__c`, Pricing Method = Block) | **Not found in RCA docs.** PAT TierType `OverrideAmount` may approximate it (our inference). | Unknown / likely gap | none official | Low |
| Percent-of-total pricing | Derived pricing (PriceBookEntryDerivedPrice) | Partial | DG p.665; Trailhead "Implement Derived Pricing" (title only) | Medium |
| Cost-plus pricing | CostBook / CostBookEntry exist | Unclear | DG deployment table | Low |
| Discount schedules (volume, term; cross-order / cross-product aggregation) | PAS/PAT (Volume, Term, ...); cumulative pricing for aggregate tiers | Mostly direct. Aggregation scopes partial. | DG; H-14 (title/snippet) | Medium |
| Contracted prices (account-level, filter-based, with discount schedule) | ContractItemPrice (+ tiers via PAS) | Partial: needs a Contract. ItemId is Product2 or ProductCategory only (field-filter based contracted prices have no direct target). | DG p.650; H-13 | Medium |
| Twin fields (implicit QL to OrderItem to Subscription copy) | Context definitions / entity mappings | Rebuild as explicit mappings | H-15; non-official | Medium |
| Subscriptions (`SBQQ__Subscription__c`) and contract-based amend/renew | Lifecycle-managed Assets + ASPs + asset-based ARC | Redesign of data | H-06; OR | Medium-High |
| Configuration attributes | Product attributes / classifications | Partial | H-06 (attribute-based design) | Medium |
| Quote templates | RCA document generation (DG deployment lists QuoteTemplateRichTextData) | Rebuild | DG | Low-Medium |
| Usage (`SBQQ__ChargeType__c`='Usage') | Usage Management (separate setup; rate cards) | Partial. DG: amending usage assets must go through an amendment quote. | DG p.1485 | Medium |

---

## 5. Official migration guidance and tools

- **Help guide "Migrate to Revenue Cloud" (H-01)** and its sub-pages (H-02 data dependencies by source system; H-03 transactional data scope and approaches; H-04/H-05 asset migration; H-06 key differences). From snippets: it covers assessment, strategy, technical prerequisites, data migration and integrations. It names two paths: CPQ-only (focus on historical asset data for amend / renew / cancel) and CPQ + Billing (also billing history or billing-schedule mapping). It warns: "Overlooking these distinctions is a primary cause of asset errors after migration." It says CPQ and RCA can run in parallel.
- **Asset migration method (H-04/H-05)**: recommended is to recreate and activate backdated initial-sale orders (composite API creates Order, OrderItem, OrderAction, OrderItemRelationship and AppUsageAssignment), then generate assets with the "Create or Update Asset From Order" invocable action (DG p.1475; requires the Assetize Order permission set). The alternative is direct asset creation. KB 004576665 lists what direct-created assets need for ARC.
- **Deployment guidance (DG ch.3 "Revenue Management Deployment")**: object load sequences and foreign keys for catalog, pricing, configurator and transaction objects. Use a GUID / external ID field for upserts. Refresh decision tables after loading PBEs or qualification rules. Activate pricing procedures and decision tables. Product data definitions must be active to appear in sales channels. DG states the section "doesn't include information about data migration from external or legacy systems."
- **salesforce.com pages (SF)**: CPQ is end of sale, not end of life; "There is no forced migration"; typical migration "3-6 months". Four migration strategies: Lift and Shift, Selective Transformation, Full Rationalization, New Business Unit / Product Line. Four rollouts: Big Bang, Pilot-First, Bridge, Cohort-Based. Named partner tools: Forsys RevRamp, IdeaHelix, Prodly.
- **No first-party Salesforce migration tool was confirmed.** Non-official (kugamon) says a Salesforce "CPQ migration assistant" is on the roadmap for December 2026. **Not verified in official sources.**

---

## 6. Candidate RCA-readiness checks

Severity guide: **Critical** = the record cannot be created in RCA, or breaks the load chain. **High** = it loads but pricing, asset generation or ARC will fail or be wrong. **Medium** = needs transformation or redesign decisions. **Low** = informational or scope sizing.

| ID | Source object | Check (plain English) | CPQ fields used | RCA requirement protected | Severity | Source URL(s) | Conf. |
|---|---|---|---|---|---|---|---|
| RCA-01 | Product2 | Active, sellable products whose selling model can't be derived: subscription-type value missing or not one of One-time / Renewable / Evergreen / Renewable-Evergreen, or recurring with no term | `IsActive`, `SBQQ__SubscriptionType__c`, `SBQQ__SubscriptionPricing__c`, `SBQQ__SubscriptionTerm__c`, `SBQQ__ChargeType__c` | Each product needs a PSM via PSMO before PBE (C1) | Critical | DG p.46, p.685-688 (PDF above); TH-1 | Medium |
| RCA-02 | Product2 | Products flagged "Renewable/Evergreen" (two selling models): flag that two PSMs, two PSMOs and duplicate PBEs per currency are needed | `SBQQ__SubscriptionType__c` | Multiple PSMs per product; PBE per PSM (C1) | Medium | DG p.685; TH-3 | Medium |
| RCA-03 | Product2 / org setting | CPQ Subscription Term Unit = Day, or product terms that don't fit the RCA PricingTermUnit picklist (Months / Annual; Quarterly / Semi-Annual per DG only) | CPQ package setting "Subscription Term Unit"; `SBQQ__SubscriptionTerm__c` | PricingTermUnit restricted picklist (C3) | High | DG p.685; OR ProductSellingModel p.4601 | Medium [VERSION-SENSITIVE] |
| RCA-04 | Product2 | One-time products carrying a subscription term or billing frequency (ambiguous; RCA one-time PSM must have null term) | `SBQQ__SubscriptionType__c`, `SBQQ__SubscriptionTerm__c`, `SBQQ__BillingFrequency__c` | One-time PSM PricingTerm/Unit must be null (C3) | Low | DG p.685 | High (rule) / Medium (relevance) |
| RCA-05 | PricebookEntry | Active products with a custom price-book entry but no standard price-book entry in the same currency | `Product2Id`, `Pricebook2Id`, `Pricebook2.IsStandard`, `CurrencyIsoCode`, `IsActive` | "You must load the standard price ... before ... custom prices" (C2) | Critical | DG p.665; TH-2 | High |
| RCA-06 | Product2 / PricebookEntry | Sellable products (active, used on open quotes or active subscriptions) with no active PBE in a price book used by those quotes or contracts | `Product2.IsActive`, `PricebookEntry.*`, `SBQQ__Quote__c.SBQQ__PriceBook__c` | QLI and OrderItem require PricebookEntryId; PBE needed for list price (C1) | Critical | OR QuoteLineItem p.4790, OrderItem; TH-3 | High |
| RCA-07 | PricebookEntry | Duplicate PBEs that would collide once a PSM is added (same product, price book, currency, derived PSM) | `Product2Id`, `Pricebook2Id`, `CurrencyIsoCode` + RCA-01 derivation | PBE per (product, price book, currency, PSM) for DT lookup | Medium | DG p.662-665; TH-3 | Medium |
| RCA-08 | SBQQ__QuoteLine__c | Open/active quote lines whose currency differs from their PBE's currency | `CurrencyIsoCode`, `SBQQ__PricebookEntryId__c`, `SBQQ__Quote__r.SBQQ__PriceBook__c` | QLI currency must match PBE currency (C19) | High | OR QuoteLineItem | High |
| RCA-09 | SBQQ__DiscountSchedule__c / SBQQ__DiscountTier__c | Tier ranges in a schedule that overlap or leave gaps | `SBQQ__Schedule__c`, `SBQQ__LowerBound__c`, `SBQQ__UpperBound__c` | "Tiers can't overlap, and no gaps are allowed between tiers." (C4) | Critical | DG p.660 (PriceAdjustmentTier usage); OR PriceAdjustmentTier | High |
| RCA-10 | SBQQ__DiscountTier__c | Tier lower bound not a positive integer (0, negative, decimal), or upper bound <= lower bound, or a non-last tier with blank upper bound | `SBQQ__LowerBound__c`, `SBQQ__UpperBound__c` | LowerBound "must be a positive integer and less than or equal to the upper bound"; UpperBound optional only on last tier (C4) | High | DG p.658-660 | High |
| RCA-11 | SBQQ__DiscountTier__c | Tiers with no discount value, or with both percent and amount set, or percent outside 0-100 | `SBQQ__Discount__c`, `SBQQ__DiscountAmount__c`, `SBQQ__Price__c` | TierType (Amount / Percentage / Override) and TierValue required; one type per tier | High | DG p.660 | Medium |
| RCA-12 | SBQQ__DiscountSchedule__c | Schedules using cross-order / cross-product aggregation, quote-level or account-level scope, or schedules attached to price books or contracted prices: flag for redesign (cumulative pricing / contract pricing) | `SBQQ__CrossOrders__c`, `SBQQ__CrossProducts__c`, `SBQQ__AggregationScope__c`, `SBQQ__PriceBook__c`, `SBQQ__Account__c` | PAS ScheduleType limited to Attribute / Bundle / Custom / Term / Volume | Medium | DG p.657; H-14 | Low-Medium |
| RCA-13 | SBQQ__ProductOption__c | Options whose parent (Configured SKU) or child (Optional SKU) product is inactive or missing | `SBQQ__ConfiguredSKU__c`, `SBQQ__OptionalSKU__c`, `Product2.IsActive` | PRC requires ParentProductId and ChildProductId; product definitions must be active to appear in sales channels | Critical | OR ProductRelatedComponent p.4576; DG p.45 | High |
| RCA-14 | SBQQ__ProductOption__c | Options with MinQuantity > MaxQuantity, or default quantity outside [min, max], or negative quantities | `SBQQ__Quantity__c`, `SBQQ__MinQuantity__c`, `SBQQ__MaxQuantity__c` | PRC Quantity / MinQuantity / MaxQuantity consistency | High | OR ProductRelatedComponent | Medium (consistency inferred) |
| RCA-15 | SBQQ__ProductFeature__c | Features with MinOptionCount > MaxOptionCount, or MinOptionCount greater than the number of options in the feature | `SBQQ__MinOptionCount__c`, `SBQQ__MaxOptionCount__c`, `SBQQ__ConfiguredSKU__c` | ProductComponentGroup min/max components | High | OR ProductComponentGroup p.4550 | Medium |
| RCA-16 | SBQQ__ProductOption__c | Bundles exceeding catalog limits: >200 components across all levels, or nesting deeper than the documented limit | `SBQQ__ConfiguredSKU__c`, `SBQQ__OptionalSKU__c` (recursive) | Bundle up to 200 components; nesting up to 3 levels (C16) | High | H-09 | Medium [VERSION-SENSITIVE] |
| RCA-17 | SBQQ__ProductOption__c | Circular bundle references (product is directly or indirectly its own option) | `SBQQ__ConfiguredSKU__c`, `SBQQ__OptionalSKU__c` | Valid bundle hierarchy (root to components) | Critical | OR ProductRelatedComponent (inferred) | Low-Medium |
| RCA-18 | SBQQ__ProductOption__c | Options of type "Related" or with a product-selling model mismatch between parent and child (e.g., one-time child on evergreen parent): flag for role mapping (BundleComponent / AddOnComponent) | `SBQQ__Type__c`, parent/child `SBQQ__SubscriptionType__c` | ChildProductRole picklist; ChildSellingModelId / ParentSellingModelId | Medium | OR ProductRelatedComponent | Low |
| RCA-19 | Product2 / SBQQ__ConfigurationAttribute__c | Bundles using configuration attributes, or more than 200 attributes per product | `SBQQ__ConfigurationAttribute__c.SBQQ__Product__c`, `SBQQ__TargetField__c` | Attribute-based model; 200 dynamic attributes per product (C16) | Medium | H-06; H-09 | Medium |
| RCA-20 | SBQQ__ContractedPrice__c | Contracted prices not linked to a Contract (account-only) | `SBQQ__Contract__c`, `SBQQ__Account__c` | ContractItemPrice.ContractId required (C18) | Critical | DG p.650 | High (field) / Medium (mapping) |
| RCA-21 | SBQQ__ContractedPrice__c | Contracted prices with no effective date, or effective date after expiration date | `SBQQ__EffectiveDate__c`, `SBQQ__ExpirationDate__c` | ContractItemPrice.StartDate required; EndDate after StartDate | High | DG p.650 | High (field) |
| RCA-22 | SBQQ__ContractedPrice__c | Filter-based contracted prices (field / value filters instead of a single product), or ones with neither price nor discount | `SBQQ__FilterField__c`, `SBQQ__FilterValue__c`, `SBQQ__Product__c`, `SBQQ__Price__c`, `SBQQ__Discount__c` | ItemId must be a Product2 or ProductCategory; DiscountType Amount / Percentage | Medium | DG p.650 | Medium |
| RCA-23 | SBQQ__Quote__c | Quotes in scope (open / primary / to be migrated) with no Opportunity | `SBQQ__Opportunity2__c`, `SBQQ__Primary__c`, `SBQQ__Status__c` | Quote.OpportunityId createable, not nillable in OR v68 | High | OR Quote p.4762 | Medium [VERSION-SENSITIVE] |
| RCA-24 | SBQQ__Quote__c | Quote status values with no mapping to the standard Quote.Status set | `SBQQ__Status__c` | Quote.Status standard options (Draft ... Denied) | Low | OR Quote | Medium |
| RCA-25 | SBQQ__QuoteLine__c | In-scope lines missing quantity, net/unit price, product or price book entry | `SBQQ__Quantity__c`, `SBQQ__NetPrice__c`, `SBQQ__ListPrice__c`, `SBQQ__Product__c`, `SBQQ__PricebookEntryId__c` | QLI QuoteId, PricebookEntryId, Quantity, UnitPrice required | Critical | OR QuoteLineItem p.4790 | High |
| RCA-26 | SBQQ__QuoteLine__c | Line discount percent < 0 or > 100 | `SBQQ__Discount__c`, `SBQQ__AdditionalDiscount__c`, `SBQQ__PartnerDiscount__c`, `SBQQ__DistributorDiscount__c` | QLI.Discount "Editable number from 0 to 100" (C5) | High | OR QuoteLineItem | High |
| RCA-27 | SBQQ__QuoteLine__c | Subscription lines (termed) with no start date and no end date or term | `SBQQ__StartDate__c`, `SBQQ__EndDate__c`, `SBQQ__SubscriptionTerm__c`, `SBQQ__EffectiveStartDate__c`, `SBQQ__Quote__r.SBQQ__StartDate__c` | Subscription length via StartDate + EndDate or StartDate + SubscriptionTerm (C6) | High | OR QuoteLineItem | High (rule) / Medium (applicability) |
| RCA-28 | SBQQ__QuoteLine__c | Line Description over 225 characters (truncation risk) | `SBQQ__Description__c` | QLI.Description "Limit: 225 characters" | Low | OR QuoteLineItem | Medium (doc may mean 255; confirm by describe) |
| RCA-29 | SBQQ__QuoteLine__c | MDQ (segmented) lines with more than 10 segments per line, or quotes mixing segmented lines with grouped ramp-style structures | `SBQQ__Dimension__c`, `SBQQ__SegmentIndex__c`, `SBQQ__SegmentKey__c`, `SBQQ__Group__c` | Ramp deals: max 10 segments per line; max 12 group segments; can't mix line and group ramps (C15) | High | H-07; H-08 | Medium [VERSION-SENSITIVE] |
| RCA-30 | SBQQ__QuoteLine__c | MDQ dimensions of a type other than yearly/custom (e.g., monthly or quarterly segments, one-time dimensions): flag for ramp SegmentType mapping | `SBQQ__Dimension__r.SBQQ__Type__c` | SegmentType Custom / FreeTrial / Yearly (/Prorated on QLI) | Medium | DG ProductRampSegment; OR QLI | Medium |
| RCA-31 | SBQQ__Quote__c / SBQQ__QuoteLine__c | Quotes or orders above 15,000 lines | `SBQQ__Quote__c` line count | Max 15,000 line items (C17) | Low | H-16 | Medium [VERSION-SENSITIVE] |
| RCA-32 | Order | In-scope orders missing Account, EffectiveDate, Status or Pricebook2 | `AccountId`, `EffectiveDate`, `Status`, `Pricebook2Id` | Order required fields | Critical | OR Order p.~3905 | High |
| RCA-33 | OrderItem | Order products whose `SBQQ__QuoteLine__c` belongs to a different quote than the parent order's quote | `OrderItem.SBQQ__QuoteLine__c`, `Order.SBQQ__Quote__c` | "the quote line item's QuoteId must match the QuoteId for the order product's parent order" | High | OR OrderItem | High |
| RCA-34 | SBQQ__Subscription__c | Termed (non-evergreen) subscriptions with null or invalid dates (no start, no end, end before start) | `SBQQ__StartDate__c`, `SBQQ__EndDate__c`, `SBQQ__SubscriptionStartDate__c`, `SBQQ__SubscriptionEndDate__c`, `SBQQ__TerminatedDate__c` | OrderItem.EndDate can't be null; ServiceDate = asset start; ASP StartDate required (C6, C9) | Critical | H-05; OR AssetStatePeriod p.~795 | Medium (snippet) / High (ASP StartDate) |
| RCA-35 | SBQQ__Subscription__c | Evergreen subscriptions (or one-time assets) that have an end date populated | `SBQQ__ProductSubscriptionType__c`/`SBQQ__SubscriptionType__c`, `SBQQ__EndDate__c` | Lifecycle End Date must be null for one-time and evergreen (C10) | High | KB 004576665; OR Asset / AssetStatePeriod | High |
| RCA-36 | SBQQ__Subscription__c | Subscriptions whose Account differs from their Contract's Account, or whose contract has no Account | `SBQQ__Account__c`, `SBQQ__Contract__r.AccountId` | Migration order AccountId must equal asset AccountId; Contract.AccountId required (C9) | High | H-05; OR Contract | Medium |
| RCA-37 | Contract / Account | Contracts with active subscriptions but no bill-to contact derivable (no contract/account contact, no billing address) | `Contract.CustomerSignedId`, `Account` contacts, `BillingAddress`, `SBQQ__Quote__r.SBQQ__PrimaryContact__c` | Order.BillToContactId = asset ContactId (C9) | High | H-05 | Medium (snippet) |
| RCA-38 | SBQQ__Subscription__c | For each subscription revision chain (original + amendments), compute net quantity per period; flag negative net quantities, overlapping segment periods for the same product/root, and revisions dated before the original start | `SBQQ__RevisedSubscription__c`, `SBQQ__Quantity__c`, `SBQQ__StartDate__c`, `SBQQ__EndDate__c`, `SBQQ__SegmentIndex__c`, `SBQQ__RequiredById__c` | ASPs are contiguous "time spans" with one quantity each; history replayed as backdated initial sale (C7, C8) | High | OR AssetStatePeriod; H-04 | Medium (non-overlap is inferred) |
| RCA-39 | SBQQ__Subscription__c | Subscriptions with amendment or renewal history: flag the replay strategy (only initial-sale orders can be backdated before Winter '27; Winter '27 adds backdated ARC) | `SBQQ__RevisedSubscription__c`, `SBQQ__RenewedSubscription__c`? (verify), `SBQQ__QuoteLine__r.SBQQ__Quote__r.SBQQ__Type__c` | C8 | Medium | H-04/H-05; H-16 | Medium [VERSION-SENSITIVE] |
| RCA-40 | SBQQ__Subscription__c | Bundle child subscriptions whose parent (RequiredBy) subscription is missing, terminated earlier, or on a different contract | `SBQQ__RequiredById__c`, `SBQQ__Contract__c`, `SBQQ__TerminatedDate__c` | OrderItemRelationship / bundle structure on migrated orders | High | H-05 (OrderItemRelationship); OR | Medium |
| RCA-41 | SBQQ__Subscription__c | Subscriptions with null or zero quantity, or null net price / MRR inputs | `SBQQ__Quantity__c`, `SBQQ__NetPrice__c`, `SBQQ__RegularPrice__c` | ASP Quantity, Amount, Mrr non-nillable; AAS Total Initial Sale Amount and Total Quantity populated (C10) | High | OR AssetStatePeriod; KB 004576665 | High (non-nillable) |
| RCA-42 | Asset | Existing Assets (Sales Cloud or CPQ one-time) in scope that have no Account and no Contact, or no Name, or no Product2 | `AccountId`, `ContactId`, `Name`, `Product2Id`, `SBQQ__QuoteLine__c` | Asset Name and AccountId/ContactId required; lifecycle management can't be switched on existing assets (C11) | High | OR Asset p.~740 | High |
| RCA-43 | Asset | Existing non-lifecycle Assets that represent recurring entitlements and would need to become lifecycle-managed: flag that they must be regenerated, not updated | `SBQQ__SubscriptionStartDate__c`, `SBQQ__SubscriptionEndDate__c`, `Product2.SBQQ__SubscriptionType__c` | HasLifecycleManagement "can't switch" (C11, C12) | Medium | OR Asset, AssetAction | High (rule) |
| RCA-44 | SBQQ__Subscription__c / OrderItem | Usage-charge subscriptions or order products (needs Usage Management; amend through quote only) | `SBQQ__ChargeType__c`, `Product2.SBQQ__ChargeType__c` | DG Initiate Amendment considerations for usage products | Medium | DG p.1485 | Medium |
| RCA-45 | Org metadata (SBQQ config) | Inventory of logic that must be rebuilt: active price rules, product rules, option constraints, summary variables, lookup objects, custom scripts / QCP, and twin-field pairs (same custom API name on SBQQ__QuoteLine__c and OrderItem / SBQQ__Subscription__c / Asset) | `SBQQ__PriceRule__c.SBQQ__Active__c`, `SBQQ__ProductRule__c.SBQQ__Active__c`, `SBQQ__OptionConstraint__c`, `SBQQ__SummaryVariable__c`, `SBQQ__CustomScript__c`, field describe | Pricing procedures, CML constraints, Apex hooks, context-definition mappings (C20, section 4) | Low (scope) | H-06; H-10; H-15 | Medium |
| RCA-46 | Product2 | Block-priced or percent-of-total products (no direct or partial RCA equivalent) | `SBQQ__PricingMethod__c` (Block / Percent Of Total / Cost), `SBQQ__BlockPricingField__c`, `SBQQ__SubscriptionPricing__c` | Section 4 gaps | Medium | DG p.665 (derived price); no official block-pricing source | Low (block) / Medium (POT) |

**Count by confidence.** Each check is counted once. Where a check has a split rating, the lower one is used.
- **High: 15** (RCA-05, 06, 08, 09, 10, 13, 21, 25, 26, 32, 33, 35, 41, 42, 43)
- **Medium: 27** (RCA-01, 02, 03, 04, 07, 11, 14, 15, 16, 19, 20, 22, 23, 24, 27, 28, 29, 30, 31, 34, 36, 37, 38, 39, 40, 44, 45)
- **Low: 4** (RCA-12, 17, 18, 46)
- **Total: 46**

Severity spread: **Critical 10** (RCA-01, 05, 06, 09, 13, 17, 20, 25, 32, 34), **High 20**, **Medium 11**, **Low 5** (RCA-04, 24, 28, 31, 45).

---

## 7. Open questions / could not verify

1. **Help-article full text.** H-01 to H-17 were read only through search snippets. In particular, check the exact wording of H-05 (order-field requirements: EndDate "can't be null" for all assets or termed only; EffectiveDate "HH:MM:SS format"), H-04 (backdating limits), H-08 (ramp limits) and H-09 (catalog limits).
2. **Official SBQQ-to-RCA mapping.** We found no Salesforce-published object or field mapping table. All mappings in section 1 are inferences (M/L) unless the object is the same standard object.
3. **Backdating [VERSION-SENSITIVE].** The migration help says only initial-sale orders can be backdated. Winter '27 release notes (snippet and non-official summaries) describe backdated amend / renew / cancel. Which applies to migration loads in the target org's release?
4. **PricingTermUnit values [VERSION-SENSITIVE].** OR v68 lists Annual / Months. DG v68 lists Months / Quarterly / Semi-Annual / Annual. Check the target org's describe.
5. **Quote.OpportunityId required?** OR v68 shows it createable and not nillable. Winter '27 quoting changes may relax this. Not confirmed.
6. **Numeric precision and scale** (Quantity, UnitPrice, Discount, LowerBound, TierValue) and text lengths (Quote.Name "225", QLI.Description "225") are not documented reliably. Use a target-org describe in the tool.
7. **Asset state periods must not overlap and must be contiguous.** Implied by the ASP definition, not stated explicitly. KB "Lifecycle Start date ... in 24hr increments" is not explained (midnight-aligned datetimes?).
8. **Block pricing, cost-plus and filter-based contracted prices.** No official RCA equivalent found.
9. **Migration assistant.** A Salesforce "CPQ migration assistant" (target December 2026) appears only in non-official sources. Not confirmed on salesforce.com or help.
10. **App Usage Assignment.** Required for RCA orders and assets (OR definition). Non-official sources say transactions fail without it. This is a load-side check, so it is not in the source-data rule pack.
11. **Catalog nesting limit [VERSION-SENSITIVE].** H-09 says 3 levels. Non-official Winter '27 summaries say 5.
12. **CPQ field API names** (e.g. `SBQQ__RenewedSubscription__c`, `SBQQ__AggregationScope__c`, `SBQQ__ProductSubscriptionType__c`) must be confirmed against the source org schema. CPQ documentation availability has changed.
13. **ARC on migrated assets.** A search summary suggested ARC "works only with assets created through order activation". KB 004576665 instead lists the conditions under which directly created assets do support ARC. We treated the KB as authoritative.
14. **CPQ + Billing source orgs** need extra billing-history or billing-schedule checks (H-02). These are out of scope for this draft.
