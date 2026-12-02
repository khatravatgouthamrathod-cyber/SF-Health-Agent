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
<!-- changelog:end -->
