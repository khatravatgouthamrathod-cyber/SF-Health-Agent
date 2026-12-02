#!/usr/bin/env node
import { writeFile } from 'node:fs/promises';
import { Command } from 'commander';
import { loadConfig } from '../core/config.js';
import { runHealthCheck } from '../core/orchestrator.js';
import { createRunContext } from '../core/run-context.js';
import { fromConnection } from '../source/salesforce/api.js';
import { checkAuth, ConnectorError } from '../source/salesforce/auth.js';
import { discover } from '../source/salesforce/discover.js';
import { countCheck } from '../source/salesforce/extract.js';

const program = new Command();

program
  .name('dha')
  .description(
    'Salesforce Data Health Agent: assess CPQ + Sales Cloud data before an RCA migration',
  )
  .version('0.1.0');

const auth = program.command('auth').description('Salesforce login checks');

auth
  .command('check')
  .description(
    'Check the saved sf CLI login for an org and report org, user, API version and packages',
  )
  .requiredOption('--org <alias>', 'sf CLI org alias')
  .option('--api-version <version>', 'API version to use, e.g. 62.0 (default: from config)')
  .action(async (opts: { org: string; apiVersion?: string }) => {
    const { config } = await loadConfig();
    const { identity: id } = await checkAuth(opts.org, opts.apiVersion ?? config.apiVersion);

    console.log('');
    console.log(`Org id:          ${id.orgId}`);
    console.log(`User:            ${id.userDisplayName} (${id.username})`);
    console.log(`Instance:        ${id.instanceUrl}`);
    console.log(`API version:     ${id.apiVersion}`);
    console.log(`CPQ (SBQQ):      ${id.hasCPQ ? 'installed' : 'NOT installed'}`);
    console.log(`Billing (blng):  ${id.hasBilling ? 'installed' : 'not installed'}`);
    console.log(
      `Packages:        ${id.packages.map((p) => `${p.namespace} ${p.version}`).join(', ') || '(none)'}`,
    );
    if (!id.hasCPQ) {
      console.error(
        '\nWarning: Salesforce CPQ is not installed in this org; most rules will be skipped.',
      );
    }
  });

program
  .command('discover')
  .description(
    'Describe the org (objects, fields, validation rules, features, counts) to org_profile.json',
  )
  .requiredOption('--org <alias>', 'sf CLI org alias')
  .option('--client <name>', 'client name (config/clients/<name>.yaml); sets the run folder')
  .option('--api-version <version>', 'API version to use, e.g. 62.0 (default: from config)')
  .action(async (opts: { org: string; client?: string; apiVersion?: string }) => {
    const { config } = await loadConfig({ client: opts.client });
    const { identity, conn } = await checkAuth(opts.org, opts.apiVersion ?? config.apiVersion);
    if (!identity.hasCPQ) {
      console.error('Warning: Salesforce CPQ is not installed; CPQ objects will show as missing.');
    }

    const ctx = await createRunContext({ client: opts.client ?? 'adhoc', orgAlias: opts.org });
    const profile = await discover(fromConnection(conn, ctx.paths.auditLog), identity);
    await writeFile(ctx.paths.orgProfile, JSON.stringify(profile, null, 2), 'utf8');

    const objects = Object.values(profile.objects);
    console.log('');
    console.log(
      `Objects found:      ${objects.filter((o) => o.exists).length} of ${objects.length}`,
    );
    for (const o of objects) {
      const count = profile.recordCounts[o.name];
      const hidden = o.notVisibleFields?.length ?? 0;
      console.log(
        `  ${o.name.padEnd(28)} ${o.exists ? `${Object.keys(o.fields).length} fields`.padEnd(11) : 'NOT FOUND  '}` +
          `${count ? `${count.count.toLocaleString()} records${count.approximate ? ' (approx)' : ''}` : ''}` +
          `${hidden ? `  [${hidden} hidden fields]` : ''}`,
      );
    }
    const active = profile.validationRules.filter((r) => r.active).length;
    console.log(`Validation rules:   ${profile.validationRules.length} (${active} active)`);
    const flags = Object.entries(profile.features).map(([k, v]) => `${k}=${v ? 'yes' : 'no'}`);
    console.log(`Features:           ${flags.join(', ')}`);
    for (const [key, values] of Object.entries(profile.statusValues)) {
      console.log(
        `Status ${key}: ${values.map((v) => `${v.value ?? '(blank)'} (${v.count})`).join(', ')}`,
      );
    }
    for (const [name, l] of Object.entries(profile.limits)) {
      console.log(`Limit ${name}: ${l.Remaining} of ${l.Max} remaining`);
    }
    if (profile.warnings.length) {
      console.error(`\n${profile.warnings.length} warnings:`);
      for (const w of profile.warnings) console.error(`  - ${w}`);
    }
    console.log(`\nWrote ${ctx.paths.orgProfile}`);
  });

program
  .command('run')
  .description(
    'Run the health check: connect, discover, plan, extract, load (check/score/report: M4-M7)',
  )
  .requiredOption('--org <alias>', 'sf CLI org alias')
  .requiredOption('--client <name>', 'client name (config/clients/<name>.yaml)')
  .option('--pack <name...>', 'rule packs to run (default: from config)')
  .option('--years <n>', 'data window in years (default: from config)', (v) => Number(v))
  .option('--resume <runId>', 'resume a run from its first unfinished step')
  .action(
    async (opts: {
      org: string;
      client: string;
      pack?: string[];
      years?: number;
      resume?: string;
    }) => {
      const { manifest, dir } = await runHealthCheck({
        orgAlias: opts.org,
        client: opts.client,
        packs: opts.pack,
        years: opts.years,
        resumeRunId: opts.resume,
      });

      console.log('\nRow counts (extracted locally vs Salesforce COUNT() with the same filter):');
      let mismatches = 0;
      for (const [object, c] of Object.entries(manifest.counts)) {
        const check = countCheck(c);
        if (check === 'mismatch' || check === 'unknown') mismatches++;
        const changed =
          check === 'org changed during extraction'
            ? ` (org changed during extraction: ${c.expected} before, ${c.expectedAfter} after)`
            : check === 'ok'
              ? ''
              : ` ${check.toUpperCase()}`;
        const added = (c.inWindow ?? 0) + (c.context ?? 0) - (c.extracted ?? 0);
        console.log(
          `  ${object.padEnd(28)} ${String(c.extracted ?? '-').padStart(9)} / ${String(c.expected ?? '-').padStart(9)}` +
            `  ${check === 'mismatch' || check === 'unknown' ? '' : 'ok'}${changed}` +
            `${added ? `  (+${added} parents fetched)` : ''}`,
        );
      }
      const orphans = Object.entries(manifest.missingParents ?? {});
      console.log(
        orphans.length
          ? `\nMissing parents (listed in table _missing_parent):\n${orphans.map(([k, n]) => `  ${k}: ${n}`).join('\n')}`
          : '\nMissing parents: none',
      );
      if (mismatches) console.error(`\n${mismatches} objects have row count mismatches`);
      console.log(`\nRun ${manifest.runId} folder: ${dir}`);
    },
  );

try {
  await program.parseAsync();
} catch (error) {
  if (error instanceof Error) {
    console.error(
      process.env.DEBUG && !(error instanceof ConnectorError) ? error.stack : error.message,
    );
  } else {
    console.error(error);
  }
  process.exitCode = 1;
}
