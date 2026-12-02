import { mkdtemp, mkdir, writeFile, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { deepMerge, loadConfig } from '../../src/core/config.js';

const repoConfig = path.resolve('config');

async function tempConfigDir(defaultYaml?: string) {
  const dir = await mkdtemp(path.join(tmpdir(), 'dha-config-'));
  await mkdir(path.join(dir, 'clients'));
  if (defaultYaml === undefined) {
    await copyFile(path.join(repoConfig, 'default.yaml'), path.join(dir, 'default.yaml'));
  } else {
    await writeFile(path.join(dir, 'default.yaml'), defaultYaml);
  }
  return dir;
}

describe('deepMerge', () => {
  it('merges nested objects and replaces arrays and scalars', () => {
    const merged = deepMerge(
      { window: { years: 4, includeActiveOlder: true }, packs: ['a'] },
      { window: { years: 2 }, packs: ['b', 'c'] },
    );
    expect(merged).toEqual({ window: { years: 2, includeActiveOlder: true }, packs: ['b', 'c'] });
  });
});

describe('loadConfig', () => {
  it('loads and validates the repo default config', async () => {
    const { config, client } = await loadConfig({ configDir: repoConfig });
    expect(config.apiVersion).toBe('auto');
    expect(config.window).toEqual({ years: 4, includeActiveOlder: false });
    expect(config.scoring.weights).toEqual({ Critical: 10, High: 5, Medium: 2, Low: 1 });
    expect(client).toBeUndefined();
  });

  it('loads the example client config', async () => {
    const { client } = await loadConfig({ configDir: repoConfig, client: 'example' });
    expect(client?.orgAlias).toBe('example-prod');
    expect(client?.rules['ACC-07']).toEqual({ enabled: false });
    expect(client?.statusMap['quote.agreed']).toEqual(['Accepted']);
  });

  it('applies overrides before validation', async () => {
    const { config } = await loadConfig({
      configDir: repoConfig,
      overrides: { apiVersion: '62.0', window: { years: 2 } },
    });
    expect(config.apiVersion).toBe('62.0');
    expect(config.window).toEqual({ years: 2, includeActiveOlder: false });
  });

  it('rejects an invalid default config with the failing path', async () => {
    const dir = await tempConfigDir('apiVersion: latest\n');
    await expect(loadConfig({ configDir: dir })).rejects.toThrow(/apiVersion/);
  });

  it('gives a fix-it message when the client file is missing', async () => {
    const dir = await tempConfigDir();
    await expect(loadConfig({ configDir: dir, client: 'nobody' })).rejects.toThrow(
      /Copy config\/clients\/example.yaml/,
    );
  });

  it('rejects a client override with an unknown severity', async () => {
    const dir = await tempConfigDir();
    await writeFile(
      path.join(dir, 'clients', 'bad.yaml'),
      'client: bad\nrules:\n  OPP-10: { severity: Urgent }\n',
    );
    await expect(loadConfig({ configDir: dir, client: 'bad' })).rejects.toThrow(/OPP-10/);
  });
});
