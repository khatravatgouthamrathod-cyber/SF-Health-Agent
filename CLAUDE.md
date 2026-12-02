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

## Progress and collaboration

- Status, open questions and the automatic change log live in docs/PROGRESS.md. When a
  milestone finishes or a question is answered, update its tables in the same commit.
- Owner decisions are logged in docs/ARCHITECTURE.md §20 "Decision log" (D1-D4 so far).
- Two people work on this repo: branch from an up-to-date main, merge origin/main before
  continuing or opening a PR (see README "Working together"). Commit subjects become rows in
  the progress tracker, so write them in plain words.
- Test org used so far: alias lrn2uat, client config lrn (latest full run 20261202-153902).
