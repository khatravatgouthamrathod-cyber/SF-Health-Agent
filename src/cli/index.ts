#!/usr/bin/env node
import { Command } from 'commander';
import { loadConfig } from '../core/config.js';
import { checkAuth, ConnectorError } from '../source/salesforce/auth.js';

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
    const id = await checkAuth(opts.org, opts.apiVersion ?? config.apiVersion);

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

try {
  await program.parseAsync();
} catch (error) {
  if (error instanceof ConnectorError) {
    console.error(error.message);
  } else {
    console.error(error instanceof Error ? (error.stack ?? error.message) : error);
  }
  process.exitCode = 1;
}
