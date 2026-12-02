# Salesforce Data Health Agent — Architecture & Build Specification

**Version** 1.0 · **Date** 2 December 2026 · **Owner** Rakesh · **Status** Ready for Phase 1 build

**Purpose of this document:** a complete, self-contained brief for Claude Code (VS Code) and any engineer building the tool. It explains what to build, in what order, how each part works, and how to know each part is done.

---

## 0. Read this first (instructions for Claude Code)

1. This document is the source of truth. Save it in the repo as `docs/ARCHITECTURE.md` and reference it from `CLAUDE.md` (template in Appendix D).
2. Build in the milestone order in §19. Do not start a milestone until the previous one meets its acceptance criteria.
3. **Phase 1 is a deterministic pipeline with no AI.** Do not add any LLM call before Phase 3.
4. **The source Salesforce org is read-only.** Never write code that performs DML, Metadata API deploys, Apex execution or any other write against it.
5. Field names in rules are standard Salesforce CPQ (`SBQQ__`) and Sales Cloud API names. Always confirm them against the org's describe output (§6.2) and skip a rule cleanly when a field is missing. Never fail the run.
6. If something here is ambiguous, or is listed under Open decisions (§20), stop and ask the owner instead of guessing.
7. Logging convention (owner's standing preference): use plain inline `console.log` / `console.error` at the point of use. Do not create logger wrappers or logging helper functions.

---

## 1. What we are building and why

A client is migrating Salesforce **CPQ + Sales Cloud** data to **Revenue Cloud Advanced (RCA)**. Before the migration, we assess the health of the source data across the whole chain, from master data (accounts, products, pricing) through opportunities, quotes, orders, contracts and subscriptions to assets. The results go to the client's executives.

Given access to a source org, the tool:

1. extracts the data (last 4 years, plus older records that are still active),
2. runs a catalog of health rules against it,
3. scores the results, and
4. produces three outputs:
    - an **executive health report** (PDF),
    - an **exception workbook** (Excel) listing every failing record by rule,
    - **machine-readable results** (JSON).

Long term, the same engine becomes an **AI agent** that people reach through **Microsoft Teams**. It will also become a module of **DataBridge**, the owner's migration platform.

---

## 2. Scope by phase

| Phase | What is delivered | Interface | AI |
|---|---|---|---|
| **1 (now)** | Health engine: extract → check (basic-correctness pack, 125 rules) → score → report | CLI in VS Code / terminal | None |
| 2 | RCA-readiness rule pack: checks source data against what RCA needs | CLI | None |
| 3 | Agent layer: org discovery and rule proposals, report narrative, Q&A on results, exploratory checks | CLI chat | Claude Agent SDK |
| 4 | Teams chat bot over the same agent | Microsoft Teams | Same agent |
| 5 | Library packaging so DataBridge can call the engine | TypeScript API | — |

**Out of scope in every phase:**

- writing to the source org,
- fixing data,
- performing the migration, and
- connecting to the target RCA org. Phase 2 checks *source* data against RCA requirements and never touches the target.

```mermaid
flowchart LR
  P1[Phase 1 Health engine + reports] --> P2[Phase 2 RCA-readiness pack] --> P3[Phase 3 AI agent layer] --> P4[Phase 4 Teams bot] --> P5[Phase 5 DataBridge module]
```

---

## 3. Design principles

1. **The source org is read-only.** The tool has no code path that writes to Salesforce.
2. **The core is deterministic and the AI sits on top.** Only approved rules feed the official health score. Anything the AI finds on its own is reported as *Exploratory, not scored* until a person approves it as a rule.
3. **Rules are data.** Each rule is one YAML file with metadata and SQL, so adding or changing a rule never requires an engine change.
4. **Every run is reproducible.** A run folder holds the manifest, org profile, extracted data, results and reports. The same run can be repeated before each mock migration and before cutover, and runs can be compared over time.
5. **Client data stays local by default.** Extracted data lives on the machine running the tool. From Phase 3 on, only metadata, counts and rule results are sent to Claude, unless the client's config explicitly allows masked record samples.
6. **The main parts can be swapped out.** The source connector, rule packs, report renderers and interfaces (CLI, Teams, DataBridge) are all separate. Every interface calls the same orchestrator function, `runHealthCheck()`.
7. **One bad rule never sinks the run.** A rule that errors is recorded as `error` with its message, and the run continues.

---

## 4. Architecture overview

```mermaid
flowchart TB
  subgraph Interfaces
    CLI[CLI - Phase 1]
    TEAMS[Teams bot - Phase 4]
    DB[DataBridge - Phase 5]
  end
  CLI --> ORCH
  TEAMS --> AGENT
  DB --> ORCH
  AGENT[Agent layer - Claude Agent SDK, read-only tools - Phase 3] --> ORCH
  ORCH[Orchestrator: runHealthCheck] --> CONN
  SRC[(Client source org: CPQ + Sales Cloud)] -- read-only via sf CLI auth --> CONN
  CONN[Salesforce connector: auth, discover, limits, Bulk API 2.0 extract] --> STORE
  STORE[Local store: Parquet + DuckDB per run] --> RULES
  RULES[Rule engine + rule packs YAML/SQL] --> SCORE[Scoring]
  SCORE --> REPORT[Report builder: PDF, Excel, JSON]
  REPORT --> RUN[(Run folder)]
```

| Component | Responsibility | Phase |
|---|---|---|
| Interfaces | CLI, Teams bot and DataBridge. These are thin layers that call the orchestrator, or the agent in the Teams case. | 1 / 4 / 5 |
| Orchestrator | Runs the pipeline steps, owns the run context and manifest, and supports resuming a run | 1 |
| Salesforce connector | Login through the saved sf CLI alias, discovery (describe, packages, features, validation rules), API limits, Bulk API 2.0 extraction, fetching missing parent records | 1 |
| Local store | Parquet files plus one DuckDB database per run, with typed tables, helper views and result tables | 1 |
| Rule engine | Loads rule packs, applies client overrides and parameters, decides which rules to skip, runs the SQL, records results | 1 |
| Scoring | Turns pass rates into object, layer and overall scores with a red/amber/green rating, plus headline numbers | 1 |
| Report builder | Executive PDF, exception workbook and results.json | 1 |
| Agent layer | Claude Agent SDK with read-only custom tools over the components above | 3 |

---

## 5. The run pipeline

```mermaid
flowchart LR
  A[1 Connect] --> B[2 Discover] --> C[3 Plan] --> D[4 Extract] --> E[5 Load] --> F[6 Check] --> G[7 Score] --> H[8 Report]
```

| # | Step | What it does | Output |
|---|---|---|---|
| 1 | Connect | Resolves the org alias, then checks the connection, running user, instance URL, API version and installed packages (SBQQ, blng) | `org_profile.json` (identity part) |
| 2 | Discover | Describes the in-scope objects: fields, types, picklists (active and inactive), visibility, validation rules, feature flags, record counts | `org_profile.json` |
| 3 | Plan | Compares the enabled rules with the org profile to decide which fields to extract per object, the window filters, and which rules to skip and why | `plan.json` |
| 4 | Extract | Runs Bulk API 2.0 queries, saves CSV then Parquet, then fetches any referenced parent records that are missing | `raw/*.parquet` |
| 5 | Load | Creates typed DuckDB tables and helper views | `health.duckdb` |
| 6 | Check | Runs every rule's population and failure SQL | `rule_result`, `rule_failure` tables |
| 7 | Score | Calculates weighted scores, ratings and headline numbers | score section of `results.json` |
| 8 | Report | Builds the PDF, the Excel workbook and the JSON results | `report/*`, `results/*` |

Each step writes its status (`pending`, `running`, `done` or `failed`) and its timings to `manifest.json`. `--resume <runId>` restarts a run from the first step that isn't done.

---

## 6. Salesforce connector

### 6.1 Authentication (sf CLI browser login)

**Setup each client org needs.** Since September 2025, Salesforce blocks unapproved connected apps for new users and has removed the OAuth device flow. Salesforce CLI now expects an **External Client App** (preferred) or a connected app in the org being authorized. So for each client org:

1. The client's admin creates an External Client App for CLI access, or installs and approves the default "Salesforce CLI" app.
2. The person running the tool logs in once:
    `sf org login web --alias <alias> --instance-url <https://...my.salesforce.com> --client-id <consumer key>`
3. **Do not use `sf org login device`.** The device flow is blocked.

**How the tool uses that login.** It never asks for, stores or logs passwords or tokens. It loads the saved alias:

```ts
import { Org } from '@salesforce/core';

const org = await Org.create({ aliasOrUsername: alias });
const conn = org.getConnection(apiVersion); // token refresh handled by the library
console.log(`Connected to ${conn.instanceUrl} as ${org.getUsername()}`);
```

**What the running user needs:**

- API Enabled,
- read access to all in-scope objects and fields (View All Data is simplest), and
- View Setup and Configuration, for the Tooling API.

Fields hidden by field-level security appear as "not visible" in discovery, and the rules that depend on them are skipped.

**Pre-flight check.** If the alias is missing or expired, the run stops with an actionable message, for example: `Run: sf org login web --alias acme-prod ...`.

### 6.2 Discovery

- `describeGlobal` runs once, then `describe` for every in-scope object (Appendix A) and every object an enabled rule needs.
- For each field it records: `name`, `label`, `type`, `nillable`, `createable`, `custom`, `calculated`, `referenceTo`, and picklist values with their `active` flag.
- Installed packages come from the Tooling API, `SELECT SubscriberPackage.NamespacePrefix, SubscriberPackageVersion.MajorVersion, SubscriberPackageVersion.MinorVersion FROM InstalledSubscriberPackage`. From that it sets `hasCPQ` (SBQQ) and `hasBilling` (blng).
- Feature flags, calculated from describe and quick counts:

| Flag | True when |
|---|---|
| `multiCurrency` | a `CurrencyIsoCode` field exists on Account |
| `mdq` | any quote line has `SBQQ__SegmentIndex__c` set |
| `blockPricing` | any product has `SBQQ__PricingMethod__c = 'Block'` |
| `evergreen` | any contract has `SBQQ__Evergreen__c = true` |
| `amendments` | any quote has `SBQQ__Type__c = 'Amendment'` |
| `renewals` | any quote has `SBQQ__Type__c = 'Renewal'` |

- **Validation rules.** List them with `SELECT Id, ValidationName, Active, ErrorMessage, EntityDefinition.QualifiedApiName FROM ValidationRule` (Tooling API). The formula sits in the `Metadata` field, which the Tooling API returns only when you query **one record at a time**, so fetch each rule separately. Phase 1 stores them. In Phase 3 the agent translates them to SQL for approval (rule GEN-03).
- **Status values in use.** Store the distinct values of key status fields: `Opportunity.StageName`, `SBQQ__Quote__c.SBQQ__Status__c`, `Order.Status`, `Contract.Status`, `Asset.Status`. These seed the client's `statusMap` (§11).
- **Record counts.** Use `/limits/recordCount?sObjects=...` (fast, approximate) for planning, and exact `SELECT COUNT()` with the window filter for the manifest.
- **API limits.** Read `/limits` before and after extraction: `DailyApiRequests`, `DailyBulkV2QueryJobs` and `DailyBulkV2QueryFileStorageMB`. Abort if what's left is below the configured floor (default 20%).

### 6.3 Extraction

- Use **Bulk API 2.0 query jobs** for every object, through the jsforce `bulk2` client on the `@salesforce/core` Connection or through the `/jobs/query` REST endpoints directly. Objects under about 2,000 rows may use the REST `query`/`queryMore` instead.
- **Fields to select.** Only the fields the enabled rules need, plus `Id`, `Name` (where it exists), `CreatedDate`, `LastModifiedDate`, `OwnerId` and `CurrencyIsoCode` (if multi-currency). Fields that are missing or not visible are left out of the SELECT, and their rules are skipped.
- **Bulk queries don't support compound fields.** Select the parts instead: `BillingStreet`, `BillingCity` and so on, not `BillingAddress`. Parent fields with dot notation are fine; child subqueries are not.
- Use `query`, not `queryAll`, so deleted records are excluded.
- Save results as CSV, convert to Parquet with DuckDB `COPY`, and record every job id in the manifest so a resumed run can download again instead of re-querying.
- Run up to 3 objects in parallel (configurable), polling with exponential backoff.
- Write every query sent to the org to `logs/audit.jsonl`.

---

## 7. Data window

| Object group | Window rule |
|---|---|
| Master data: Product2, Pricebook2, PricebookEntry, product features and options, discount schedules and tiers, block prices, contracted prices, price and product rules | **Everything.** These are small and needed for reference checks. |
| Opportunity, SBQQ__Quote__c, Order, Contract | `CreatedDate >= windowStart`, **or** still active (below) |
| Child records: OpportunityLineItem, SBQQ__QuoteLine__c, SBQQ__QuoteLineGroup__c, OrderItem | **In scope whenever the parent is in scope.** Filter through the parent relationship (e.g. `SBQQ__Quote__r.CreatedDate >= windowStart OR ...`) so it mirrors the parent's window. |
| SBQQ__Subscription__c, Asset | `CreatedDate >= windowStart`, or still active, or linked to an in-scope contract |
| Account, Contact, User | Records referenced by anything in scope. Accounts created in the window with no activity are also kept, for rule ACC-07. |

**"Still active", by object** (when `window.includeActiveOlder = true`):

- Contract: `Status = 'Activated' AND (EndDate >= TODAY OR EndDate = null)`
- Subscription: `(SBQQ__EndDate__c >= TODAY OR SBQQ__EndDate__c = null) AND (SBQQ__TerminatedDate__c = null OR SBQQ__TerminatedDate__c >= TODAY)`
- Asset: `(UsageEndDate >= TODAY OR UsageEndDate = null)` and status not in the client's inactive asset statuses
- Opportunity and quote: `IsClosed = false` (open records of any age, so the staleness rules can flag them)

**Filling in missing parents.** After extraction, collect every lookup Id (account, product, opportunity, quote, contract, `SBQQ__RevisedSubscription__c`, `SBQQ__RequiredBy__c`, `SBQQ__MasterContract__c` and so on) that isn't already local. Fetch those records by Id in chunks (REST `WHERE Id IN (...)`, about 200 Ids per query) and load them with `_in_window = false`. Rules use them as context but don't count them in a rule's population. Any Ids still missing after this step are real orphans, which the referential-integrity rules report.

**The `_in_window` column.** Every table gets `_in_window BOOLEAN`, and rule populations filter on `_in_window` by default.

**Config:** `window.years` (default 4), `window.includeActiveOlder` (default true), and `window.start` (optional fixed date that overrides `years`).

---

## 8. Local store

### 8.1 Run folder

```text
runs/<client>/<org-alias>/<YYYYMMDD-HHmmss>/
  manifest.json      run id, config snapshot, pack versions, step status, bulk job ids, timings, row counts
  org_profile.json   discovery output
  plan.json          extraction plan + skipped rules with reasons
  raw/<Object>.parquet
  health.duckdb      typed tables, helper views, result tables
  results/results.json
  results/rule_results.csv
  report/<client>-data-health-<date>.pdf
  report/<client>-exceptions-<date>.xlsx
  logs/run.log       console output
  logs/audit.jsonl   every query sent to the source org (and, from Phase 3, every agent tool call)
```

`runs/` is excluded from git. Run folders hold client data, so treat them as confidential (retention policy is listed in §20).

### 8.2 DuckDB conventions

- One table per object, named after the API name in lowercase: `opportunity`, `sbqq__quote__c`. Column names are field API names in lowercase.
- Type mapping from describe:

| Salesforce types | DuckDB type |
|---|---|
| id, reference, string, picklist, multipicklist, textarea, email, phone, url | `VARCHAR` |
| boolean | `BOOLEAN` |
| int | `BIGINT` |
| double, currency, percent | `DOUBLE` |
| date | `DATE` |
| datetime | `TIMESTAMP` (UTC) |

- Keep the 18-character Ids exactly as the API returns them.
- Helper views live in `sql/views/*.sql`, for example `v_quote_line_totals`, `v_subscription_net_qty` and `v_won_opportunity_chain`.
- Result tables:

```sql
CREATE TABLE rule_result (
  run_id VARCHAR, rule_id VARCHAR, pack VARCHAR,
  status VARCHAR,            -- passed | failed | skipped | error
  population BIGINT, failed BIGINT, pass_rate DOUBLE,
  skip_reason VARCHAR, error VARCHAR, duration_ms BIGINT
);
CREATE TABLE rule_failure (
  run_id VARCHAR, rule_id VARCHAR, object VARCHAR,
  record_id VARCHAR, record_name VARCHAR, account_id VARCHAR,
  detail JSON
);
```

- The agent (Phase 3) opens the database in **read-only mode** only.

---

## 9. Rule packs

### 9.1 Layout

```text
rules/
  basic-correctness/   pack.yaml + one YAML file per rule (ACC-01.yaml ... GEN-06.yaml)   Phase 1
  rca-readiness/       pack.yaml + rules                                                Phase 2
  proposed/            rules drafted by the agent; never run in scored mode             Phase 3
```

### 9.2 Rule file schema

```yaml
id: OPP-01
version: 1
status: approved          # approved | draft | proposed
title: Closed Won with no products (no line items)
layer: Sales
object: Opportunity
severity: Critical        # Critical | High | Medium | Low
category: Consistency     # Completeness | Validity | Consistency | Referential integrity |
                          # Duplicates | Reconciliation | Staleness
why: Revenue is recorded with nothing sold
requires:
  objects: [Opportunity]
  fields: [Opportunity.IsWon, Opportunity.HasOpportunityLineItem]
  features: []            # e.g. [multiCurrency] or [mdq]
params: {}
population: |
  SELECT id FROM opportunity WHERE _in_window AND iswon
failures: |
  SELECT id AS record_id, name AS record_name, accountid AS account_id,
         json_object('amount', amount, 'closeDate', closedate) AS detail
  FROM opportunity
  WHERE _in_window AND iswon AND NOT hasopportunitylineitem
```

A rule with parameters (OPP-10, stale open opportunities):

```yaml
id: OPP-10
params:
  stale_days: 90
population: |
  SELECT id FROM opportunity WHERE _in_window AND NOT isclosed
failures: |
  SELECT id AS record_id, name AS record_name, accountid AS account_id,
         json_object('closeDate', closedate) AS detail
  FROM opportunity
  WHERE _in_window AND NOT isclosed AND closedate < current_date - $stale_days
```

A reconciliation rule (SUB-06, net quantity below zero across a subscription and its amendments):

```yaml
id: SUB-06
population: |
  SELECT id FROM sbqq__subscription__c
  WHERE _in_window AND sbqq__revisedsubscription__c IS NULL
failures: |
  WITH net AS (
    SELECT coalesce(sbqq__revisedsubscription__c, id) AS root_id,
           sum(sbqq__quantity__c) AS net_qty
    FROM sbqq__subscription__c
    GROUP BY 1
  )
  SELECT r.id AS record_id, r.name AS record_name, r.sbqq__account__c AS account_id,
         json_object('netQuantity', n.net_qty, 'contractId', r.sbqq__contract__c) AS detail
  FROM net n JOIN sbqq__subscription__c r ON r.id = n.root_id
  WHERE r._in_window AND n.net_qty < 0
```

**What every rule must follow:**

- `population` and `failures` are each a single read-only `SELECT` or `WITH` statement.
- `failures` returns exactly `record_id`, `record_name`, `account_id` and `detail`.
- Every failing `record_id` must also be in the population. The engine checks this and marks the rule `error` if not.
- Parameters are bound as DuckDB named parameters (`$name`), **never concatenated into the SQL string**. A list parameter is used with `list_contains($statuses, col)`.

### 9.3 Engine behaviour

1. Load every YAML file in the enabled packs, validate it against a zod schema, and make sure rule IDs are unique.
2. Apply the client overrides (§11): turn rules off, change severity, change parameters.
3. **Skip** a rule (status `skipped`, with the reason recorded) when:
    - a required object or field is missing or not visible,
    - a required feature flag is off (reason: "not applicable"), or
    - its status isn't `approved` in a scored run.
4. Run `population` and `failures` with a timeout for each rule (default 120 s). Write the counts to `rule_result` and the failures to `rule_failure`, capped by `maxStoredFailuresPerRule`.
5. Calculate `pass_rate = 1 - failed / population`. When the population is 0, the rule is `passed` with `pass_rate = null` and is shown as "no records".
6. Rules don't depend on each other. Run them one after another or with limited parallelism on separate DuckDB connections.

### 9.4 Keeping in step with the rule catalog

The Sheet **"RCA Migration – Basic Data Correctness Rules"** (125 rules) is the business source of truth for rule IDs, wording, severity, category and the client's decisions. Appendix B reproduces it.

`dha rules import-catalog <catalog.csv> --client <name>` does two things:

- updates the YAML metadata (`title`, `why`, `severity`, `category`, `layer`, `object`), and
- writes the client's decisions (Approve / Modify / Drop, plus comments) into `config/clients/<name>.yaml`.

SQL stays in the YAML files, written and tested by engineers or Claude Code. A rule ID never changes once published.

---

## 10. Scoring

- **Severity weights** (configurable): Critical 10, High 5, Medium 2, Low 1.
- **Score for an object, a layer or the whole org:**
    `100 × Σ(weight × pass_rate) / Σ(weight)`, over the rules in that group whose population is above 0.
- **Red / amber / green (RAG):** Green at 95 or above, Amber from 85 to below 95, Red below 85.
- **Overrides for Critical rules:**
    - Any failure on a Critical rule caps the object and its layer at Amber.
    - A Critical rule failing on more than 1% of its population forces Red.
- **Headline numbers:**
    1. Records assessed: in-window records across all objects.
    2. Records that block the migration: distinct records failing at least one Critical rule.
    3. Share of Closed Won deals with a complete chain (rule GEN-01).
    4. Top 10 issues, ranked by `weight × failed`.
- All weights and thresholds are starting proposals to agree with the client (§20).

---

## 11. Configuration

#### `config/default.yaml`

```yaml
apiVersion: auto              # or e.g. "62.0"
window: { years: 4, includeActiveOlder: true }
packs: [basic-correctness]
limits:
  apiFloorPct: 20
  bulkConcurrency: 3
  ruleTimeoutSec: 120
  maxStoredFailuresPerRule: 1000000
scoring:
  weights: { Critical: 10, High: 5, Medium: 2, Low: 1 }
  rag: { green: 95, amber: 85 }
  critical: { anyFailureCapsAt: Amber, redAboveFailurePct: 1 }
report: { brandName: "", logoPath: "", excelMaxRowsPerTab: 100000 }
ai:                           # Phase 3
  enabled: false
  model: ""                   # set to a current Claude model when Phase 3 starts
  allowRecordSamples: false
  maskFields: [Email, Phone, MobilePhone, Name]
```

#### `config/clients/<client>.yaml`

```yaml
client: acme
orgAlias: acme-prod
rules:
  OPP-03: { params: { agreedStatuses: [Accepted, Approved] } }
  PRC-03: { params: { freeProductCodes: [SUPPORT-FREE] } }
  ACC-07: { enabled: false }        # client decision: Drop
  OPP-10: { severity: Low }         # client decision: Modify
statusMap:                          # seeded by discovery, confirmed by the client
  quote.agreed: [Accepted]
  quote.open: [Draft, In Review, Approved, Presented]
  asset.inactive: [Obsolete, Returned]
```

**Secrets:**

- Phase 1 needs none, because the sf CLI holds the Salesforce login.
- Phase 3 needs `ANTHROPIC_API_KEY` in the environment.
- Phase 4 needs Teams app credentials, kept in the environment or a key vault.
- Never commit `.env`.

---

## 12. Reports

### 12.1 Executive PDF (about 8 to 12 pages)

1. **Cover:** client, org, run date, data window.
2. **Overall health score** with its RAG rating and the four headline numbers (§10).
3. **Scorecard by layer:** score, RAG, rules failed, records affected.
4. **Top 10 issues:** what's wrong in plain English, records affected, why it matters, suggested fix (fix, exclude or accept).
5. **One page per layer:** scores per object and a table of failing rules.
6. **Next steps:** what to fix before migration, what to leave out, what to accept.
7. **Appendix:** method, data window, every rule with its pass rate, skipped rules with reasons.

How it's built:

- HTML templates in `src/report/templates/`, rendered to PDF with Playwright (Chromium) `page.pdf()`.
- Charts are inline SVG generated in TypeScript, so no chart library is needed.
- **The PDF contains only totals and counts, never record-level data.**

### 12.2 Exception workbook (ExcelJS)

- A **Summary** tab: rule, severity, category, population, failed, pass rate.
- **One tab per failing rule**, named after the rule ID, with:
    - Record Id, as a hyperlink to `<instanceUrl>/<Id>`,
    - Record name,
    - Account Id,
    - one column per key in `detail`.
- Each tab is capped at `excelMaxRowsPerTab` rows. Anything beyond the cap goes into a CSV next to the workbook, with a note in the tab saying so.

### 12.3 results.json

This is the versioned contract (`schemaVersion`) that the agent, the Teams bot and DataBridge consume. Its shape is in Appendix C.

---

## 13. Agent layer (Phase 3)

### 13.1 Runtime

- Built on the **Claude Agent SDK for TypeScript** (`@anthropic-ai/claude-agent-sdk`).
- Custom tools are defined with `tool()`, wrapped in an in-process MCP server with `createSdkMcpServer()`, and passed to `query()` through `mcpServers`.
- `allowedTools` restricts the agent to these tools. Built-in file-writing and shell tools are turned off for the agent.

### 13.2 Tools (all read-only)

| Tool | What it does | Guardrail |
|---|---|---|
| `list_runs`, `get_run_summary` | List runs and read a run's headline results | — |
| `get_rule_results` | Rule results for a run, with filters (layer, severity, status) | — |
| `get_org_profile` | Discovery output for a run | — |
| `sample_failures` | Failing records for one rule | At most 50 rows. Fields masked per config. Only Ids and counts unless `allowRecordSamples` is on. |
| `query_local` | SQL against the run's DuckDB | Read-only connection; one SELECT or WITH statement; at most 500 rows returned; 60 s timeout |
| `query_source` | SOQL against the source org | REST query only; LIMIT required (at most 2,000); 50 queries per session by default; every query logged to `audit.jsonl` |
| `propose_rule` | Drafts a new rule | Checks the schema, test-runs it on the latest run, saves it to `rules/proposed/` with status `proposed`. It is never approved automatically. |
| `start_run` | Starts the health pipeline | Returns a run id; the run executes in the background |

There is deliberately **no tool** that writes to Salesforce, edits an approved rule, or deletes a run.

### 13.3 What the agent does

1. **Discovers the org and proposes rules.** It reads the org profile (custom fields, status picklists, validation rules) and proposes `statusMap` entries, parameter values and new rules. One example is translating the org's active validation rules into SQL that finds records breaking them (GEN-03).
2. **Writes the report narrative.** It writes the executive summary and the commentary for each layer from `results.json`. **Number check:** every number in the narrative must appear in `results.json`. If one doesn't, the sentence is rewritten or dropped.
3. **Answers questions about the results**, for example "Why are 300 contracts failing CTR-01?" It uses the tools and answers with evidence: the rule, the counts and sample Ids.
4. **Runs exploratory checks.** It can decide on and run its own queries through `query_local` or `query_source`. These findings appear in a separate report section, **Exploratory findings (not scored)**, together with the exact query used. A person can promote a finding to a rule (`propose_rule`, then approve).

### 13.4 What is sent to Claude

- **By default:** metadata, counts and rule results.
- **Record-level samples:** only when the client config sets `allowRecordSamples: true`, and then with masked fields.

The setting in force is recorded in the manifest and stated in the report's appendix.

---

## 14. Teams interface (Phase 4)

- **SDK:** a Teams-only bot built with the **Microsoft Teams SDK (TypeScript)**. Use the **Microsoft 365 Agents SDK** instead only if the agent must also reach Microsoft 365 Copilot or other channels. Don't use TeamsFx or the Bot Framework SDK; both are deprecated.
- **Hosting:** a Node service (host to be decided, §20) runs the orchestrator and the agent.
    - Long runs execute as background jobs, and the bot posts progress messages to the user as the run moves along.
    - At the end the bot posts a summary card with links to the PDF and Excel (delivery through SharePoint/OneDrive is to be decided).
- **Salesforce login on the host:**
    - The bot uses the sf CLI login store on the host machine.
    - An operator authorizes each client org once on that host with `sf org login web`, set up as in §6.1.
    - The bot refers to org aliases only and never accepts passwords or tokens in chat.
- **Access control:** an allowlist of Teams user ids for each client. Every command is logged with the user's id.
- **Example messages:** "run health check for acme", "status", "top issues", "why is OPP-01 failing?", "send me the Excel".

---

## 15. DataBridge integration (Phase 5)

Package the engine as a library with a single entry point:

```ts
export async function runHealthCheck(options: RunOptions): Promise<RunResult>;
```

- The CLI, the Teams bot and DataBridge all call this function.
- `results.json` is the contract between them, and it is versioned.
- Nothing CLI-specific may live in the core.

---

## 16. Repository layout

```text
sf-data-health/
  CLAUDE.md                         points to docs/ARCHITECTURE.md + conventions (Appendix D)
  docs/ARCHITECTURE.md              this document
  package.json  tsconfig.json  vitest.config.ts  eslint.config.js  .gitignore
  config/default.yaml
  config/clients/example.yaml
  rules/basic-correctness/pack.yaml, <RULE-ID>.yaml x 125
  rules/rca-readiness/              Phase 2
  rules/proposed/                   Phase 3
  sql/views/*.sql
  src/
    cli/index.ts                    commander-based CLI
    core/orchestrator.ts            runHealthCheck(), step runner, resume
    core/run-context.ts             paths, manifest read/write
    core/config.ts                  load + merge + validate (zod)
    source/salesforce/auth.ts       Org.create(alias), pre-flight
    source/salesforce/discover.ts   describe, packages, feature flags, validation rules, counts
    source/salesforce/limits.ts
    source/salesforce/window.ts     WHERE clauses per object
    source/salesforce/extract.ts    Bulk API 2.0 jobs, CSV -> Parquet, parent closure
    source/fixtures/extract.ts      loads fixture CSVs instead of an org (tests, demos)
    store/duckdb.ts  store/load.ts  store/type-map.ts
    rules/schema.ts  rules/loader.ts  rules/executor.ts  rules/catalog-import.ts
    scoring/score.ts
    report/json.ts  report/excel.ts  report/pdf.ts  report/charts.ts  report/templates/*.html
    agent/                          Phase 3: agent.ts, tools/*.ts
    teams/                          Phase 4
  test/
    fixtures/<scenario>/<Object>.csv   synthetic data, no client data ever
    rules/<RULE-ID>.test.ts            one passing + one failing record per rule
    e2e/run.test.ts                    full pipeline on fixtures, no org needed
  runs/                             git-ignored
```

The whole pipeline must run end to end on fixture CSVs **without a Salesforce org** (`--from-fixtures`). This is how CI and rule tests work.

---

## 17. CLI

```text
dha auth check   --org <alias>
dha discover     --org <alias> [--client <name>]
dha run          --org <alias> --client <name> [--pack basic-correctness] [--years 4]
                 [--resume <runId>] [--from-fixtures <dir>]
dha report       --run <runId>                      rebuild reports from an existing run
dha rules list | validate | test [--rule <id>]
dha rules import-catalog <catalog.csv> --client <name>
dha diff         --run <runIdA> --run <runIdB>      compare two runs (after M7)
```

`dha` is a working name, so rename it freely.

---

## 18. Engineering conventions

- **Language and runtime:** TypeScript in strict mode, ES modules, current Node.js LTS.
- **Logging:** plain inline `console.log` / `console.error` where the event happens. No logger wrappers and no logging helper functions. Never log tokens, passwords or record-level personal data; log counts and Ids only.
- **Validation:** zod for config, rule files and `results.json`.
- **Errors:**
    - A rule error never stops the run.
    - A connector error stops the run with a message telling the user what to do.
- **Tests:** Vitest.
    - Every rule has a fixture test with one passing and one failing record.
    - One end-to-end test runs the full pipeline on fixtures.
    - Target at least 80% coverage on `core/`, `rules/` and `scoring/`.
- **Quality gates:** ESLint and Prettier. CI runs lint, typecheck, tests and `dha rules validate`.
- **Suggested dependencies:** `@salesforce/core`, `@duckdb/node-api`, `exceljs`, `playwright`, `zod`, `yaml`, `commander`. Phase 3 adds `@anthropic-ai/claude-agent-sdk`; Phase 4 adds the Teams SDK packages. Check current versions and APIs when installing.
- **Security:**
    - `runs/` and `.env` are git-ignored.
    - Run folders contain client data.
    - Use synthetic data only in fixtures.

---

## 19. Milestones and acceptance criteria

| # | Milestone | Done when |
|---|---|---|
| M1 | Scaffold + auth | `dha auth check --org X` prints the org id, user, instance, API version and whether CPQ and Billing are installed. A missing or expired alias gives a clear fix-it message. |
| M2 | Discovery | `org_profile.json` contains every in-scope object, its fields and picklists, the validation rule list with formulas, feature flags, status values in use, and record counts. |
| M3 | Extract + load | **Row counts:** every in-scope object is in the run folder, and local row counts match SOQL `COUNT()` for the same filters. **Missing parents:** after the fill-in step, every remaining missing parent is listed. **Resume:** a run killed during extraction completes with `--resume`. |
| M4 | Rule engine | Schema validation, parameters, client overrides and skip logic work. The 19 Critical rules are implemented with passing fixture tests, and `rule_result` and `rule_failure` are filled in. |
| M5 | Full basic pack | All 125 basic-correctness rules are implemented, each with a fixture test, and `dha rules validate` passes. |
| M6 | Scoring + Excel + JSON | Scores and RAG follow §10, the workbook follows §12.2, and `results.json` validates against its schema. |
| M7 | Executive PDF | A PDF following §12.1 is produced from a real org run, with no record-level data in it. |
| M8 | RCA-readiness pack (Phase 2) | A separate pack runs alongside the basic pack, with its own section in the report. |
| M9 | Agent (Phase 3) | **Capabilities:** the tools and guardrails from §13 are in place, the narrative passes the number check, and Q&A and rule proposals work. **Safety:** tests prove no tool can write to Salesforce. |
| M10 | Teams bot (Phase 4) | An allowlisted user can start a run, follow its progress, get the summary and files, and ask questions. |
| M11 | DataBridge module (Phase 5) | `runHealthCheck()` is published as a library, and the CLI uses only that API. |

---

## 20. Open decisions (ask the owner)

1. Scoring weights and RAG thresholds: §10 has the starting values, to be agreed with the client.
2. Report branding: the owner's company, the client, or both.
3. Retention of run folders (for example, delete after 90 days) and encryption at rest.
4. Whether masked record samples may be sent to Claude (Phase 3), decided per client.
5. Teams bot hosting (Azure App Service or the owner's own server) and how files are delivered (SharePoint/OneDrive).
6. Whether to add JWT headless login for the hosted bot later.
7. The data window. The default is the last 4 years plus older records that are still active; a strict 4-year cut-off is the alternative.

### Decision log

| # | Date | Decision |
|---|---|---|
| D1 | 2 Dec 2026 | Standard `Quote` and `QuoteLineItem` are **in scope** alongside CPQ quotes (the lrn2uat sandbox holds ~26k standard quotes and ~228k lines). Extracted and loaded like other quote objects; rules for them are to be defined and agreed. "Still active" for a standard quote: its opportunity is open (`Opportunity.IsClosed = false`), as for CPQ quotes. |
| D2 | 2 Dec 2026 | Open decision 7 (data window): **strict 4-year window for now** (`window.includeActiveOlder: false`). Older records that are still active are not extracted as in-window records; they appear only as context when referenced (missing-parent fill). The "still active" logic stays implemented and can be switched back on in config. |
| D3 | 2 Dec 2026 | The tool is generic, not client-specific: client config is an optional override and every rule runs at its catalog default without one. **Build order changed:** M4 rule engine (with the 19 Critical rules), then the RCA-readiness pack (M8, Phase 2) ahead of M5–M7. |
| D4 | 2 Dec 2026 | RCA requirements (mandatory fields, lengths, number precision, allowed values, CPQ→RCA mapping, unsupported features) are **drafted from Salesforce documentation** with sources cited. RCA-readiness rules start as `status: draft` (reported, not scored) until reviewed by the owner or an RCA expert. |

---

## Appendix A — In-scope objects

| Object | Layer | Window | Notes |
|---|---|---|---|
| Account | Customer master | Referenced + window | Billing address parts, Type, ParentId, OwnerId, CurrencyIsoCode |
| Contact | Customer master | Referenced + window | Email, AccountId |
| User | Cross-chain | Referenced | Id, Name, IsActive (owners) |
| Product2 | Product catalog | All | ProductCode, IsActive, Family, SBQQ subscription and pricing fields |
| Pricebook2, PricebookEntry | Pricing | All | IsActive, UnitPrice, CurrencyIsoCode |
| SBQQ__ProductFeature__c, SBQQ__ProductOption__c | Product catalog | All | Bundle structure, min/max |
| SBQQ__DiscountSchedule__c, SBQQ__DiscountTier__c | Pricing | All | Tier bounds and discounts |
| SBQQ__BlockPrice__c, SBQQ__ContractedPrice__c | Pricing | All | Bounds, dates |
| SBQQ__PriceRule__c, SBQQ__PriceCondition__c, SBQQ__PriceAction__c, SBQQ__ProductRule__c, SBQQ__ErrorCondition__c | Pricing | All | Active rules without conditions or actions |
| Opportunity, OpportunityLineItem | Sales | Window / via parent | Stage, IsWon, IsClosed, Amount, primary quote |
| SBQQ__Quote__c, SBQQ__QuoteLine__c, SBQQ__QuoteLineGroup__c | Quoting | Window / via parent | Status, Type, Primary, amounts, dates, bundle links, MDQ |
| Quote, QuoteLineItem (standard, non-CPQ) | Quoting | Window / via parent | Status, IsSyncing, OpportunityId, amounts, dates. *Added by owner decision 2 Dec 2026 (Decision log D1); rules still to be defined.* |
| Order, OrderItem | Orders | Window / via parent | Status, totals, quote links, dates |
| Contract | Contracts & subscriptions | Window or active | Status, dates, term, renewal fields |
| SBQQ__Subscription__c | Contracts & subscriptions | Window, active or under an in-scope contract | Quantity, dates, revision and bundle links |
| Asset | Assets | Window or active | Quantity, status, dates, revision and bundle links |

---

## Appendix B — Basic-correctness rule catalog (125 rules)

Severity: **C** = Critical, **H** = High, **M** = Medium, **L** = Low. The live, client-approved version is in the Sheet "RCA Migration – Basic Data Correctness Rules".

| ID | Object | Check | Sev | Category | Fields used |
|---|---|---|---|---|---|
| ACC-01 | Account | Duplicate accounts: same name (ignoring case, punctuation and suffixes like Inc/Ltd/GmbH) in the same billing country | H | Duplicates | `Name, BillingCountry, Website` |
| ACC-02 | Account | Account with quotes, orders or contracts but no billing address (street, city or country blank) | H | Completeness | `BillingStreet, BillingCity, BillingCountry` |
| ACC-03 | Account | Parent account missing, or the account hierarchy loops back on itself | M | Referential integrity | `ParentId` |
| ACC-04 | Account | Account type says Prospect but it has Closed Won deals, active contracts or assets | M | Consistency | `Type, related Opportunity / Contract / Asset` |
| ACC-05 | Account | Account currency differs from the currency of its active contracts (multi-currency orgs only) | M | Consistency | `CurrencyIsoCode, Contract.CurrencyIsoCode` |
| ACC-06 | Account | Account owned by an inactive user | L | Validity | `OwnerId -> User.IsActive` |
| ACC-07 | Account | Account with no opportunity, quote, order, contract or asset in the 4-year window | L | Staleness | `Related record counts` |
| CON-01 | Contact | Duplicate contacts: same email on the same account | M | Duplicates | `Email, AccountId` |
| CON-02 | Contact | Contact used as a quote's primary contact but has no email | M | Completeness | `SBQQ__Quote__c.SBQQ__PrimaryContact__c, Contact.Email` |
| CON-03 | Contact | Email address in an invalid format | L | Validity | `Email` |
| CON-04 | Contact | Contact not linked to any account | L | Referential integrity | `AccountId` |
| PRD-01 | Product | Same product code used by more than one product | C | Duplicates | `ProductCode` |
| PRD-02 | Product | Product code blank on a product used in quotes, orders, subscriptions or assets | H | Completeness | `ProductCode` |
| PRD-03 | Product | Inactive product still used on open quotes, active subscriptions or active assets | H | Consistency | `IsActive + references from QuoteLine / Subscription / Asset` |
| PRD-04 | Product | Active product with no active price in the standard price book | H | Completeness | `PricebookEntry (standard price book), IsActive` |
| PRD-05 | Product | Contradictory subscription setup, e.g. Subscription Pricing set but Subscription Type = One-time, or Charge Type = Recurring with no Subscription Pricing | H | Consistency | `SBQQ__SubscriptionPricing__c, SBQQ__SubscriptionType__c, SBQQ__ChargeType__c` |
| PRD-06 | Product | Pricing Method = Block but no block price tiers exist | H | Completeness | `SBQQ__PricingMethod__c, SBQQ__BlockPrice__c` |
| PRD-07 | Product | Subscription product with no default subscription term | M | Completeness | `SBQQ__SubscriptionTerm__c` |
| PRD-08 | Product | Two active products with the same name but different codes | L | Duplicates | `Name, ProductCode, IsActive` |
| PRD-09 | Product | Product family blank | L | Completeness | `Family` |
| BND-01 | Product Option | Bundle option points to an inactive or missing product | H | Referential integrity | `SBQQ__OptionalSKU__c` |
| BND-02 | Product Option | Option sits in a feature that belongs to a different bundle | H | Referential integrity | `SBQQ__Feature__c, SBQQ__ConfiguredSKU__c` |
| BND-03 | Product Option | Circular bundle: a product contains itself, directly or through nested bundles | C | Referential integrity | `SBQQ__ConfiguredSKU__c -> SBQQ__OptionalSKU__c chain` |
| BND-04 | Product Option | Quantity rules contradict: minimum above maximum, or default quantity outside min-max | M | Validity | `SBQQ__Quantity__c, SBQQ__MinQuantity__c, SBQQ__MaxQuantity__c` |
| BND-05 | Product Feature | Feature min/max option counts contradict, or the minimum is more than the options available | M | Validity | `SBQQ__MinOptionCount__c, SBQQ__MaxOptionCount__c` |
| BND-06 | Product Option | Same product added twice to the same bundle feature | M | Duplicates | `SBQQ__ConfiguredSKU__c, SBQQ__OptionalSKU__c, SBQQ__Feature__c` |
| PRC-01 | Price Book Entry | Product has no price for a currency used on its quotes or contracts (multi-currency orgs only) | H | Completeness | `PricebookEntry.CurrencyIsoCode` |
| PRC-02 | Price Book Entry | Inactive price entry or inactive price book still used by open quotes | M | Consistency | `IsActive, SBQQ__QuoteLine__c.SBQQ__PricebookEntryId__c` |
| PRC-03 | Price Book Entry | Zero or negative list price on a product that isn't free by design (client to confirm free products) | M | Validity | `UnitPrice` |
| PRC-04 | Discount Tier | Discount tiers overlap or leave gaps (one tier's upper bound isn't the next tier's lower bound) | H | Validity | `SBQQ__DiscountSchedule__c, SBQQ__LowerBound__c, SBQQ__UpperBound__c` |
| PRC-05 | Discount Tier | Discount above 100% or below 0% | H | Validity | `SBQQ__Discount__c` |
| PRC-06 | Block Price | Block price tiers overlap or leave gaps for the same product, price book and currency | H | Validity | `SBQQ__Product__c, SBQQ__PriceBook2__c, SBQQ__LowerBound__c, SBQQ__UpperBound__c` |
| PRC-07 | Contracted Price | Contracted price expires before it starts, or two contracted prices for the same account and product overlap | M | Validity | `SBQQ__Account__c, SBQQ__Product__c, SBQQ__EffectiveDate__c, SBQQ__ExpirationDate__c` |
| PRC-08 | Contracted Price | Contracted price for an inactive product, or for an account with no active contract | L | Staleness | `SBQQ__Product__c, SBQQ__Account__c` |
| PRC-09 | Price Rule / Product Rule | Active price rule with no conditions or no actions; active product rule with no conditions | L | Completeness | `SBQQ__PriceCondition__c, SBQQ__PriceAction__c, SBQQ__ErrorCondition__c` |
| OPP-01 | Opportunity | Closed Won with no products (no line items) | C | Consistency | `IsWon, HasOpportunityLineItem` |
| OPP-02 | Opportunity | Closed Won with no primary quote | H | Consistency | `IsWon, SBQQ__PrimaryQuote__c` |
| OPP-03 | Opportunity | Closed Won whose primary quote is still Draft, In Review or Rejected (status list confirmed with client) | H | Consistency | `SBQQ__PrimaryQuote__r.SBQQ__Status__c` |
| OPP-04 | Opportunity | Amount doesn't equal the sum of its line items | H | Reconciliation | `Amount, OpportunityLineItem.TotalPrice` |
| OPP-05 | Opportunity | Line items don't match the primary quote's lines (count or total) | H | Reconciliation | `OpportunityLineItem.SBQQ__QuoteLine__c, SBQQ__QuoteLine__c` |
| OPP-06 | Opportunity | Closed Won but never ordered or contracted (where the client's process requires it) | H | Consistency | `SBQQ__Ordered__c, SBQQ__Contracted__c, Order, Contract` |
| OPP-07 | Opportunity | Closed Lost but has an accepted quote, an order or an activated contract | H | Consistency | `IsClosed, IsWon, related Quote / Order / Contract` |
| OPP-08 | Opportunity | Opportunity has no account | H | Referential integrity | `AccountId` |
| OPP-09 | Opportunity | Currency or price book differs from the primary quote's | H | Consistency | `CurrencyIsoCode, Pricebook2Id, SBQQ__PrimaryQuote__r.SBQQ__PriceBook__c` |
| OPP-10 | Opportunity | Open opportunity whose close date is more than 90 days past | M | Staleness | `IsClosed, CloseDate` |
| OPP-11 | Opportunity | Closed opportunity with a close date in the future | M | Validity | `IsClosed, CloseDate` |
| OPP-12 | Opportunity Product | Line item with zero quantity | M | Validity | `Quantity` |
| QTE-01 | Quote | Quote with no lines that is primary, approved, presented or accepted | C | Consistency | `SBQQ__LineItemCount__c, SBQQ__Primary__c, SBQQ__Status__c` |
| QTE-02 | Quote | More than one primary quote on the same opportunity | C | Duplicates | `SBQQ__Primary__c, SBQQ__Opportunity2__c` |
| QTE-03 | Quote | Amendment quote not linked to the contract it amends | C | Referential integrity | `SBQQ__Type__c, SBQQ__MasterContract__c` |
| QTE-04 | Quote | Quote has no opportunity or no account | H | Referential integrity | `SBQQ__Opportunity2__c, SBQQ__Account__c` |
| QTE-05 | Quote | Quote's account differs from its opportunity's account | H | Consistency | `SBQQ__Account__c, SBQQ__Opportunity2__r.AccountId` |
| QTE-06 | Quote | Net amount doesn't equal the sum of its line net totals | H | Reconciliation | `SBQQ__NetAmount__c, SBQQ__QuoteLine__c.SBQQ__NetTotal__c` |
| QTE-07 | Quote | Quote never finished calculating (flagged as uncalculated) | H | Validity | `SBQQ__Uncalculated__c` |
| QTE-08 | Quote | End date before start date, or no start date on a quote with subscription lines | H | Validity | `SBQQ__StartDate__c, SBQQ__EndDate__c, SBQQ__SubscriptionTerm__c` |
| QTE-09 | Quote | Marked as ordered but no order exists | H | Referential integrity | `SBQQ__Ordered__c, Order.SBQQ__Quote__c` |
| QTE-10 | Quote | Renewal quote whose opportunity isn't linked to the contract being renewed | H | Referential integrity | `SBQQ__Type__c, SBQQ__Opportunity2__r.SBQQ__RenewedContract__c` |
| QTE-11 | Quote | No price book, or an inactive one | H | Completeness | `SBQQ__PriceBook__c, Pricebook2.IsActive` |
| QTE-12 | Quote | Accepted quote on an opportunity that is still open or was lost | M | Consistency | `SBQQ__Status__c, SBQQ__Opportunity2__r.StageName` |
| QTE-13 | Quote Line Group | Quote set to group lines but some lines have no group, or groups with no lines | M | Consistency | `SBQQ__LineItemsGrouped__c, SBQQ__QuoteLine__c.SBQQ__Group__c` |
| QTE-14 | Quote | Expired quote (expiration date passed) still Draft or Presented on an open opportunity | L | Staleness | `SBQQ__ExpirationDate__c, SBQQ__Status__c` |
| QLI-01 | Quote Line | Line with no product, or the product no longer exists | C | Referential integrity | `SBQQ__Product__c` |
| QLI-02 | Quote Line | Bundle component whose parent line is missing or sits on another quote | C | Referential integrity | `SBQQ__RequiredBy__c` |
| QLI-03 | Quote Line | Zero or blank quantity on a new line (amendment lines being removed are excluded) | H | Validity | `SBQQ__Quantity__c, SBQQ__Existing__c, SBQQ__PriorQuantity__c` |
| QLI-04 | Quote Line | Negative quantity on a quote that isn't an amendment | H | Validity | `SBQQ__Quantity__c, SBQQ__Quote__r.SBQQ__Type__c` |
| QLI-05 | Quote Line | List price or net price blank | H | Completeness | `SBQQ__ListPrice__c, SBQQ__NetPrice__c` |
| QLI-06 | Quote Line | Subscription line with no start or end date (on the line or the quote) | H | Completeness | `SBQQ__EffectiveStartDate__c, SBQQ__EffectiveEndDate__c, SBQQ__SubscriptionPricing__c` |
| QLI-07 | Quote Line | Line end date before start date | H | Validity | `SBQQ__StartDate__c, SBQQ__EndDate__c` |
| QLI-08 | Quote Line | Price entry inactive, or from a different price book or currency than the quote | H | Consistency | `SBQQ__PricebookEntryId__c, SBQQ__Quote__r.SBQQ__PriceBook__c` |
| QLI-09 | Quote Line | Amendment or renewal line not linked to the subscription or asset it changes, or linked to one on another account | H | Referential integrity | `SBQQ__UpgradedSubscription__c, SBQQ__RenewedSubscription__c, SBQQ__UpgradedAsset__c, SBQQ__RenewedAsset__c` |
| QLI-10 | Quote Line | Multi-dimensional (MDQ) segments missing, out of sequence or overlapping (MDQ orgs only) | H | Referential integrity | `SBQQ__SegmentIndex__c, SBQQ__Dimension__c, SBQQ__SegmentKey__c` |
| QLI-11 | Quote Line | Negative net price on a product that isn't a credit or discount item | M | Validity | `SBQQ__NetPrice__c` |
| QLI-12 | Quote Line | Bundle component with no product option reference | M | Referential integrity | `SBQQ__ProductOption__c, SBQQ__RequiredBy__c` |
| QLI-13 | Quote Line | Exact duplicate lines on the same quote (same product, parent, dates, quantity and price) | L | Duplicates | `SBQQ__Product__c, SBQQ__RequiredBy__c, SBQQ__Quantity__c, SBQQ__NetPrice__c` |
| ORD-01 | Order | Activated order with no order products | C | Consistency | `Status, OrderItem` |
| ORD-02 | Order | Order total doesn't match its source quote (orders split by design excluded) | H | Reconciliation | `TotalAmount, SBQQ__Quote__r.SBQQ__NetAmount__c` |
| ORD-03 | Order | Order is missing products that are on its source quote | H | Reconciliation | `OrderItem.SBQQ__QuoteLine__c` |
| ORD-04 | Order | Order's account differs from its quote's or opportunity's account | H | Consistency | `AccountId, SBQQ__Quote__r.SBQQ__Account__c` |
| ORD-05 | Order | Marked as contracted but no contract or subscriptions were created | H | Referential integrity | `SBQQ__Contracted__c, ContractId` |
| ORD-06 | Order | Order has no source quote (manual order; client to confirm these are expected) | M | Referential integrity | `SBQQ__Quote__c` |
| ORD-07 | Order | Draft order older than 90 days | M | Staleness | `Status, EffectiveDate, CreatedDate` |
| ORD-08 | Order Product | End date before start date, or a subscription order product with no end date | H | Validity | `ServiceDate, EndDate, SBQQ__SubscriptionPricing__c` |
| ORD-09 | Order Product | Bundle component whose parent order product is missing | H | Referential integrity | `SBQQ__RequiredBy__c` |
| ORD-10 | Order Product | Quantity or unit price differs from the quote line it came from | M | Reconciliation | `Quantity, UnitPrice, SBQQ__QuoteLine__c` |
| CTR-01 | Contract | Activated contract with no subscriptions and no assets | C | Consistency | `Status, SBQQ__Subscription__c, Asset` |
| CTR-02 | Contract | End date before start date, or no end date on a contract that isn't evergreen | C | Validity | `StartDate, EndDate, SBQQ__Evergreen__c` |
| CTR-03 | Contract | Contract's account differs from its subscriptions' or assets' account | H | Consistency | `AccountId, SBQQ__Subscription__c.SBQQ__Account__c` |
| CTR-04 | Contract | Subscriptions dated outside the contract's start and end dates | H | Consistency | `StartDate, EndDate, SBQQ__Subscription__c dates` |
| CTR-05 | Contract | More than one contract created from the same order or opportunity (where not split by design) | H | Duplicates | `SBQQ__Order__c, SBQQ__Opportunity__c` |
| CTR-06 | Contract | Contract term (months) doesn't match its start and end dates | M | Validity | `ContractTerm, StartDate, EndDate` |
| CTR-07 | Contract | Contract has no source opportunity, quote or order | M | Referential integrity | `SBQQ__Opportunity__c, SBQQ__Quote__c, SBQQ__Order__c` |
| CTR-08 | Contract | Flagged as Renewal Forecast or Renewal Quoted but no renewal opportunity is linked | M | Referential integrity | `SBQQ__RenewalForecast__c, SBQQ__RenewalQuoted__c, SBQQ__RenewalOpportunity__c` |
| CTR-09 | Contract | Expired contract (end date passed) with no renewal and no termination: churned or missed? | M | Staleness | `EndDate, SBQQ__RenewalOpportunity__c, renewal Contract` |
| CTR-10 | Contract | Draft contract older than 90 days | L | Staleness | `Status, CreatedDate` |
| SUB-01 | Subscription | Subscription has no contract | C | Referential integrity | `SBQQ__Contract__c` |
| SUB-02 | Subscription | Subscription has no product or no account | C | Referential integrity | `SBQQ__Product__c, SBQQ__Account__c` |
| SUB-03 | Subscription | Start or end date missing (non-evergreen) | C | Completeness | `SBQQ__StartDate__c, SBQQ__EndDate__c` |
| SUB-04 | Subscription | End date before start date | C | Validity | `SBQQ__StartDate__c, SBQQ__EndDate__c` |
| SUB-05 | Subscription | Negative-quantity record (an amendment reduction) not linked to the subscription it reduces | C | Referential integrity | `SBQQ__Quantity__c, SBQQ__RevisedSubscription__c` |
| SUB-06 | Subscription | Net quantity for a product on a contract (original plus all amendments) is below zero | C | Reconciliation | `SBQQ__Quantity__c grouped by SBQQ__RevisedSubscription__c / root` |
| SUB-07 | Subscription | Amendment record linked to a subscription on a different contract, product or account | H | Referential integrity | `SBQQ__RevisedSubscription__c` |
| SUB-08 | Subscription | Zero-quantity subscription with no amendment link | H | Validity | `SBQQ__Quantity__c, SBQQ__RevisedSubscription__c` |
| SUB-09 | Subscription | Bundle component whose parent subscription can't be found | H | Referential integrity | `SBQQ__RequiredById__c, SBQQ__RootId__c` |
| SUB-10 | Subscription | Duplicate subscriptions: same contract, product, dates and quantity with no amendment link | H | Duplicates | `SBQQ__Contract__c, SBQQ__Product__c, dates, SBQQ__Quantity__c` |
| SUB-11 | Subscription | Active subscription (end date in the future) on a contract that has ended or isn't activated | H | Consistency | `SBQQ__EndDate__c, Contract.Status, Contract.EndDate` |
| SUB-12 | Subscription | MDQ segments with gaps or overlaps in their dates (MDQ orgs only) | H | Consistency | `SBQQ__SegmentIndex__c, SBQQ__SegmentStartDate__c, SBQQ__SegmentEndDate__c` |
| SUB-13 | Subscription | No source quote line or order product (created by hand) | M | Referential integrity | `SBQQ__QuoteLine__c, SBQQ__OrderProduct__c` |
| SUB-14 | Subscription | Net price blank or zero on a paid product | M | Completeness | `SBQQ__NetPrice__c` |
| SUB-15 | Subscription | Terminated date outside the subscription's start and end dates | M | Validity | `SBQQ__TerminatedDate__c, SBQQ__StartDate__c, SBQQ__EndDate__c` |
| AST-01 | Asset | Asset has no product or no account | C | Referential integrity | `Product2Id, AccountId` |
| AST-02 | Asset | Net quantity across an asset and its revisions is below zero | C | Reconciliation | `Quantity, SBQQ__RevisedAsset__c` |
| AST-03 | Asset | Asset's account differs from the account on its source order or quote | H | Consistency | `AccountId, SBQQ__OrderProduct__r.Order.AccountId` |
| AST-04 | Asset | Zero or negative quantity with no link to the asset it revises | H | Validity | `Quantity, SBQQ__RevisedAsset__c` |
| AST-05 | Asset | Bundle component whose parent asset is missing or on another account | H | Referential integrity | `SBQQ__RequiredByAsset__c, ParentId, RootAssetId` |
| AST-06 | Asset | Duplicate assets: same account, product and source order product | H | Duplicates | `AccountId, Product2Id, SBQQ__OrderProduct__c` |
| AST-07 | Asset | No source quote line or order product (created by hand) | M | Referential integrity | `SBQQ__QuoteLine__c, SBQQ__OrderProduct__c` |
| AST-08 | Asset | Status contradicts the dates, e.g. an active status with a usage end date in the past | M | Consistency | `Status, InstallDate, UsageEndDate` |
| AST-09 | Asset | Asset exists for a product set up as a subscription, or a subscription exists for a product not set up as one | M | Consistency | `Product2.SBQQ__SubscriptionPricing__c` |
| AST-10 | Asset | Purchase or install date blank | L | Completeness | `PurchaseDate, InstallDate` |
| GEN-01 | All | Closed Won deal whose chain stops part-way: opportunity -> primary quote -> order -> contract -> subscriptions / assets | H | Referential integrity | `Opportunity -> Quote -> Order -> Contract -> Subscription / Asset` |
| GEN-02 | All | Currency changes along the chain (opportunity, quote, order, contract, subscription) | H | Consistency | `CurrencyIsoCode on each object` |
| GEN-03 | All | Records that break the org's own current required fields or validation rules (older data created before the rules existed) | H | Validity | `Rules pulled from org metadata` |
| GEN-04 | All | Picklist values that are no longer active in the org (legacy values) | M | Validity | `Field describe: active picklist values` |
| GEN-05 | All | Legacy or external ID fields blank or duplicated (where the client uses them) | M | Duplicates | `Client's external ID fields` |
| GEN-06 | All | Opportunities, quotes and contracts owned by inactive users | L | Validity | `OwnerId -> User.IsActive` |

---

## Appendix C — Core TypeScript contracts

```ts
export type Severity = 'Critical' | 'High' | 'Medium' | 'Low';
export type Category =
  | 'Completeness' | 'Validity' | 'Consistency' | 'Referential integrity'
  | 'Duplicates' | 'Reconciliation' | 'Staleness';
export type Rag = 'Green' | 'Amber' | 'Red' | 'NA';
export type StepName =
  | 'connect' | 'discover' | 'plan' | 'extract' | 'load' | 'check' | 'score' | 'report';

export interface RuleDefinition {
  id: string; version: number; status: 'approved' | 'draft' | 'proposed';
  title: string; layer: string; object: string;
  severity: Severity; category: Category; why: string;
  requires: { objects: string[]; fields: string[]; features: string[] };
  params: Record<string, unknown>;
  population: string;   // single SELECT returning id
  failures: string;     // single SELECT returning record_id, record_name, account_id, detail
}

export interface RuleResult {
  ruleId: string; pack: string;
  status: 'passed' | 'failed' | 'skipped' | 'error';
  population: number; failed: number; passRate: number | null;
  skipReason?: string; error?: string; durationMs: number;
}

export interface Score {
  score: number | null; rag: Rag;
  rulesRun: number; rulesFailed: number; recordsFailed: number;
}

export interface HealthScore {
  overall: Score;
  layers: Record<string, Score>;
  objects: Record<string, Score>;
  headline: {
    recordsAssessed: number;
    blockingRecords: number;
    wonDealsCompleteChainPct: number | null;
    topIssues: { ruleId: string; failed: number; impact: number }[];
  };
}

export interface RunManifest {
  runId: string; client: string; orgAlias: string; orgId: string;
  startedAt: string; finishedAt?: string;
  configSnapshot: unknown;
  packs: { name: string; version: string }[];
  window: { start: string; includeActiveOlder: boolean };
  steps: Record<StepName, { status: 'pending' | 'running' | 'done' | 'failed';
                            startedAt?: string; finishedAt?: string; error?: string }>;
  bulkJobs: Record<string, string>;                       // object -> job id
  counts: Record<string, { inWindow: number; context: number }>;
  ai?: { enabled: boolean; allowRecordSamples: boolean };  // Phase 3
}

export interface RunResult {
  schemaVersion: '1.0';
  manifest: RunManifest;
  ruleResults: RuleResult[];
  score: HealthScore;
  exploratoryFindings?: { title: string; query: string; summary: string }[]; // Phase 3
  reports: { pdf?: string; excel?: string; json: string };
}

export interface RunOptions {
  orgAlias: string; client: string; packs?: string[];
  years?: number; resumeRunId?: string; fromFixturesDir?: string;
}
```

---

## Appendix D — Suggested CLAUDE.md for the repo

```markdown
# sf-data-health

Read docs/ARCHITECTURE.md before any change. It is the source of truth.

- Build milestone by milestone (ARCHITECTURE.md section 19); meet acceptance criteria first.
- Source Salesforce org is READ-ONLY. Never add DML, deploys or Apex execution.
- No LLM calls before Phase 3.
- Rules = YAML + SQL in rules/<pack>/. Engine changes are not needed to add a rule.
- Every rule needs a fixture test (one pass, one fail) in test/rules/.
- Logging: plain inline console.log / console.error. No logger wrappers or helpers.
- Never log tokens, passwords or record-level personal data.
- Use fixtures (synthetic data only) for tests; never commit runs/ or .env.
- When unsure, or for anything in "Open decisions", ask the owner.
```
