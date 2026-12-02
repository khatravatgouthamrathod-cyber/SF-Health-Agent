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
- M3 Extract + load: done (2026-12-02, `dha run --org lrn2uat --client lrn`: 29/29 objects match COUNT(), 9 orphans listed in _missing_parent, kill + `--resume` verified)
- M4 Rule engine: done (2026-12-02, 19 Critical rules with fixture tests; run 20261202-153902 on lrn2uat: 0 errors, 0 skips)
- Next (decision D3): RCA-readiness pack (M8), from the docs-based requirements draft (D4), then M5-M7
- Open question for owner: ~6.2k activated contracts in lrn2uat have no opportunity, quote or order (CTR-01) - legal agreements to exclude, or real defects?
- Owner decisions are logged in docs/ARCHITECTURE.md §20 "Decision log" (D1: standard Quote/QuoteLineItem in scope)
