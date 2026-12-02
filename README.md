# SF Health Agent

Assesses the health of Salesforce **CPQ + Sales Cloud** data before a migration to **Revenue
Cloud Advanced (RCA)**. It reads a source org (read-only), runs a catalog of data health rules,
and reports what is broken across the chain from products and pricing through opportunities,
quotes, orders, contracts, subscriptions and assets.

- Design and build plan: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- What's done, what's next, and every change: [docs/PROGRESS.md](docs/PROGRESS.md)

## Setup

Needs Node.js 22+ and the Salesforce CLI.

```bash
npm install
npm install -g @salesforce/cli
sf org login web --alias <alias> --instance-url https://<domain>.my.salesforce.com
npm run dha -- auth check --org <alias>
```

On Windows PowerShell, if scripts are blocked, use `npm.cmd` and `sf.cmd`.

## Commands

```bash
npm run dha -- auth check --org <alias>                 # check the login
npm run dha -- discover   --org <alias> --client <name> # describe the org
npm run dha -- run        --org <alias> --client <name> # extract, load and run the rules
npm run dha -- run        --org <alias> --client <name> --resume <runId>
npm run dha -- rules list | validate
npm test                                                # unit and rule fixture tests
```

Each run writes to `runs/<client>/<org>/<timestamp>/`. Run folders hold client data and are
never committed.

## Working together

`main` always works: CI runs lint, typecheck, tests and rule validation on every push and pull
request.

1. **Start from the latest main**
   ```bash
   git checkout main
   git pull
   git checkout -b <your-name>/<short-topic>      # e.g. goutham/rca-pack
   ```
2. **Commit as you go**, with messages that say what changed in plain words (the first line
   becomes a row in the progress tracker), e.g. `Add RCA-03: termed products need a selling model`.
3. **Bring in your colleague's work** before you continue or open a pull request:
   ```bash
   git fetch origin
   git merge origin/main
   ```
4. **Push and open a pull request** into `main`; merge it once CI is green.
   ```bash
   git push -u origin <your-name>/<short-topic>
   ```
5. When a milestone is finished or a question is answered, update the tables at the top of
   [docs/PROGRESS.md](docs/PROGRESS.md) in the same pull request.

### Progress tracker

On every push to `main` (including merged pull requests), the **Progress tracker** GitHub Action
adds one row per commit to the change log in [docs/PROGRESS.md](docs/PROGRESS.md): date, who,
commit, what changed, and which areas (rule ids, connector, engine, tests, docs...). It commits
that update itself, so run `git pull` before starting work.
