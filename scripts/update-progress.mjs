#!/usr/bin/env node
// Adds one row per new commit to the change log in docs/PROGRESS.md.
// Run by .github/workflows/progress-tracker.yml on every push to main, or locally:
//   node scripts/update-progress.mjs [<from-sha>] [<to-sha>]
// With no range it logs every commit not yet in the log.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = 'docs/PROGRESS.md';
const START = '<!-- changelog:start -->';
const END = '<!-- changelog:end -->';
const ZERO = /^0+$/;

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

const [from, to = 'HEAD'] = process.argv.slice(2);
const range = from && !ZERO.test(from) ? `${from}..${to}` : to;

// Oldest first, real commits only (merge commits repeat what they merge).
const SEP = '\x1f';
const commits = git(
  'log',
  '--no-merges',
  '--reverse',
  `--format=%H${SEP}%an${SEP}%aI${SEP}%s`,
  range,
)
  .split('\n')
  .filter(Boolean)
  .map((line) => {
    const [sha, author, date, subject] = line.split(SEP);
    return { sha, author, date, subject };
  })
  .filter((c) => !/\[skip progress\]/i.test(c.subject) && !/^github-actions/i.test(c.author));

/** Which parts of the project a commit touched, from its file paths. */
function areas(sha) {
  const files = git('diff-tree', '--no-commit-id', '--name-only', '-r', '--root', sha)
    .split('\n')
    .filter(Boolean);
  const found = new Set();
  const ruleIds = new Set();
  for (const f of files) {
    if (f.startsWith('rules/')) {
      const id = f.match(/([A-Z]{2,4}-\d{2,3})\.yaml$/)?.[1];
      if (id) ruleIds.add(id);
      else found.add('Rules');
    } else if (f.startsWith('src/source/')) found.add('Salesforce connector');
    else if (f.startsWith('src/store/')) found.add('Local store');
    else if (f.startsWith('src/rules/')) found.add('Rule engine');
    else if (f.startsWith('src/scoring/')) found.add('Scoring');
    else if (f.startsWith('src/report/')) found.add('Reports');
    else if (f.startsWith('src/agent/')) found.add('AI agent');
    else if (f.startsWith('src/teams/')) found.add('Teams bot');
    else if (f.startsWith('src/core/')) found.add('Pipeline');
    else if (f.startsWith('src/cli/')) found.add('CLI');
    else if (f.startsWith('test/')) found.add('Tests');
    else if (f.startsWith('config/')) found.add('Config');
    else if (f.startsWith('.github/') || f.startsWith('scripts/')) found.add('CI / tooling');
    else if (f.startsWith('package')) found.add('Dependencies');
    else if (f.endsWith('.md')) found.add('Docs');
    else found.add('Other');
  }
  const list = [...found].sort();
  if (ruleIds.size) list.unshift(`Rules: ${[...ruleIds].sort().join(', ')}`);
  return list.join('; ');
}

const cell = (text) => text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

const content = readFileSync(FILE, 'utf8');
const start = content.indexOf(START);
const end = content.indexOf(END);
if (start < 0 || end < start) throw new Error(`${FILE} is missing the ${START} / ${END} markers`);

const logged = content.slice(start, end);
const repoUrl =
  process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}`
    : null;

const rows = commits
  .filter((c) => !logged.includes(c.sha.slice(0, 7)))
  .map((c) => {
    const short = c.sha.slice(0, 7);
    const link = repoUrl ? `[${short}](${repoUrl}/commit/${c.sha})` : short;
    const date = c.date.slice(0, 16).replace('T', ' ');
    return `| ${date} | ${cell(c.author)} | ${link} | ${cell(c.subject)} | ${cell(areas(c.sha))} |`;
  })
  .reverse(); // newest first

if (rows.length === 0) {
  console.log('No new commits to log');
  process.exit(0);
}

const header = '| Date | Who | Commit | What changed | Areas |\n|---|---|---|---|---|';
const existing = logged
  .slice(START.length)
  .split('\n')
  .filter((l) => l.startsWith('| ') && !l.startsWith('| Date |'));
const table = [header, ...rows, ...existing].join('\n');

writeFileSync(FILE, `${content.slice(0, start)}${START}\n${table}\n${content.slice(end)}`);
console.log(`Logged ${rows.length} commit(s) in ${FILE}`);
