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

## Commands

- `npm run dha -- <command>` runs the CLI from source (e.g. `npm run dha -- auth check --org acme-prod`)
- `npm run build` compiles to dist/; `npm link` then exposes `dha` globally
- `npm test`, `npm run typecheck`, `npm run lint`

## Progress

- M1 Scaffold + auth: done (2026-12-02, verified against lrn2uat sandbox: CPQ SBQQ 262.7, no Billing, API 68.0)
- M2 Discovery: done (2026-12-02, `dha discover --org lrn2uat --client lrn`: 27/27 objects, 121 validation rules with formulas)
- M3 Extract + load: next
- Open question for owner: lrn2uat also has standard Quote (~26k) / QuoteLineItem (~228k) records, outside the spec's CPQ-only scope
