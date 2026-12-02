#!/usr/bin/env node
import { writeFile } from 'node:fs/promises';
import { Command } from 'commander';
import { loadConfig } from '../core/config.js';
import { createRunContext } from '../core/run-context.js';
import { fromConnection } from '../source/salesforce/api.js';
import { checkAuth, ConnectorError } from '../source/salesforce/auth.js';
import { discover } from '../source/salesforce/discover.js';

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
    for (const [name, count] of Object.entries(profile.informationalCounts)) {
      console.log(`Not in scope:       ${name} has ${count ?? '?'} records`);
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
