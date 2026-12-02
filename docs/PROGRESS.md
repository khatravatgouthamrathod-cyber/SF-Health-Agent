# Progress tracker

What is built, what is next, and what changed when. The **milestones** and **open questions**
are kept by hand: update them in the same commit that finishes the work. The **change log** at
the bottom fills itself in: a GitHub Action adds a row for every commit pushed to `main`.

Spec: [ARCHITECTURE.md](ARCHITECTURE.md) (milestones in §19, decision log in §20).

## Milestones

| # | Milestone | Status | Notes |
|---|---|---|---|
| M1 | Scaffold + auth (`dha auth check`) | ✅ Done | Verified against a CPQ sandbox |
| M2 | Discovery (`dha discover`) | ✅ Done | 29 objects, validation rules with formulas, features, counts |
| M3 | Extract + load (`dha run`) | ✅ Done | Bulk API 2.0 → Parquet → DuckDB; row counts match; resume verified |
| M4 | Rule engine + 19 Critical rules | ✅ Done | Fixture test per rule |
| M8 | RCA-readiness pack (Phase 2) | 🔄 Next | Moved ahead of M5–M7 (decision D3); requirements drafted from Salesforce docs (D4) |
| M5 | Full basic pack (125 rules) | ⏳ Planned | 19 of 125 done |
| M6 | Scoring + Excel + JSON | ⏳ Planned | |
| M7 | Executive PDF | ⏳ Planned | |
| M9 | AI agent (Phase 3) | ⏳ Planned | |
| M10 | Teams bot (Phase 4) | ⏳ Planned | |
| M11 | DataBridge module (Phase 5) | ⏳ Planned | |

## Open questions

| Raised | Question | Owner | Status |
|---|---|---|---|
| 2 Dec 2026 | ~6.2k activated contracts in the test sandbox have no opportunity, quote or order (rule CTR-01). Legal agreements to exclude (e.g. by record type), or real defects? | Rakesh | Open |
| 2 Dec 2026 | Rules for standard `Quote` / `QuoteLineItem` (in scope per decision D1) to be defined and agreed | Rakesh | Open |
| 2 Dec 2026 | Review the RCA requirements draft ([RCA-REQUIREMENTS.md](RCA-REQUIREMENTS.md)): 46 candidate checks (RCA-01 to RCA-46) with sources and confidence. Which to build first? Open items in its §7 (e.g. backdating, term units) | Rakesh | Open |

## Change log

Newest first. Written automatically by `.github/workflows/progress-tracker.yml`; don't edit by
hand. Put `[skip progress]` in a commit message to leave that commit out.

<!-- changelog:start -->
| Date | Who | Commit | What changed | Areas |
|---|---|---|---|---|
| 2026-12-02 15:55 | Goutham Rathod | [7e945e9](https://github.com/khatravatgouthamrathod-cyber/SF-Health-Agent/commit/7e945e920ac84beb2b957042d16ad239f5b5c245) | Add RCA requirements draft for review | Docs |
| 2026-12-02 15:54 | Goutham Rathod | [834e909](https://github.com/khatravatgouthamrathod-cyber/SF-Health-Agent/commit/834e909f01ebe33782870640709223646f9b0765) | Add progress tracker, CI and collaboration guide | CI / tooling; Docs; Other |
| 2026-12-02 15:47 | Goutham Rathod | [b179611](https://github.com/khatravatgouthamrathod-cyber/SF-Health-Agent/commit/b179611a53eb6339e7794a5631b1d01389171569) | M4: rule engine and the 19 Critical basic-correctness rules | Rules: AST-01, AST-02, BND-03, CTR-01, CTR-02, OPP-01, ORD-01, PRD-01, QLI-01, QLI-02, QTE-01, QTE-02, QTE-03, SUB-01, SUB-02, SUB-03, SUB-04, SUB-05, SUB-06; CLI; Docs; Pipeline; Rule engine; Rules; Tests |
| 2026-12-02 15:21 | Goutham Rathod | [063db5d](https://github.com/khatravatgouthamrathod-cyber/SF-Health-Agent/commit/063db5d11621dc8fe984716e0757d13c27505f29) | M3: extract and load with Bulk API 2.0 and DuckDB | CLI; Config; Dependencies; Docs; Local store; Pipeline; Salesforce connector; Tests |
| 2026-12-02 14:54 | Goutham Rathod | [4278484](https://github.com/khatravatgouthamrathod-cyber/SF-Health-Agent/commit/427848439c7e83a9eb3af4752e08b56aedab02f1) | Add standard Quote and QuoteLineItem to scope (owner decision D1) | CLI; Docs; Salesforce connector; Tests |
| 2026-12-02 14:49 | Goutham Rathod | [579e64e](https://github.com/khatravatgouthamrathod-cyber/SF-Health-Agent/commit/579e64e8e32a71f16d72fa209b911f2908438975) | M2: org discovery to org_profile.json | CLI; Config; Docs; Pipeline; Salesforce connector; Tests |
| 2026-12-02 14:42 | Goutham Rathod | [57c7a5a](https://github.com/khatravatgouthamrathod-cyber/SF-Health-Agent/commit/57c7a5a6d8a948bd1e3906fa04c8a7564333dcf8) | M1: project scaffold, config loading and sf CLI auth check | CLI; Config; Dependencies; Docs; Other; Pipeline; Salesforce connector; Tests |
<!-- changelog:end -->
