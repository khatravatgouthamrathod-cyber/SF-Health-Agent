import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'yaml';
import type { ClientConfig } from '../core/config.js';
import {
  packSchema,
  ruleSchema,
  type LoadedRule,
  type PackDefinition,
  type RuleDefinition,
} from './schema.js';

export interface LoadedPack {
  pack: PackDefinition;
  rules: LoadedRule[];
}

function issues(file: string, error: { issues: { path: PropertyKey[]; message: string }[] }) {
  const lines = error.issues.map(
    (i) => `  - ${i.path.map(String).join('.') || '(root)'}: ${i.message}`,
  );
  return `Invalid rule file ${file}:\n${lines.join('\n')}`;
}

/** Loads and validates every rule file in one pack directory. */
export async function loadPack(rulesDir: string, name: string): Promise<LoadedPack> {
  const dir = path.join(rulesDir, name);
  const packFile = path.join(dir, 'pack.yaml');
  if (!existsSync(packFile)) throw new Error(`Rule pack "${name}" not found (${packFile})`);
  const pack = packSchema.safeParse(parse(await readFile(packFile, 'utf8')));
  if (!pack.success) throw new Error(issues(packFile, pack.error));

  const files = (await readdir(dir)).filter((f) => f.endsWith('.yaml') && f !== 'pack.yaml').sort();
  const rules: LoadedRule[] = [];
  for (const file of files) {
    const full = path.join(dir, file);
    const parsed = ruleSchema.safeParse(parse(await readFile(full, 'utf8')));
    if (!parsed.success) throw new Error(issues(full, parsed.error));
    if (`${parsed.data.id}.yaml` !== file) {
      throw new Error(
        `Rule file ${full} holds rule ${parsed.data.id}; name it ${parsed.data.id}.yaml`,
      );
    }
    rules.push({ ...parsed.data, pack: name, file: full });
  }
  return { pack: pack.data, rules };
}

/** Applies a client's overrides (§11): turn rules off, change severity, change parameters. */
export function applyOverrides(rules: LoadedRule[], client?: ClientConfig): LoadedRule[] {
  if (!client) return rules;
  const known = new Set(rules.map((r) => r.id));
  for (const id of Object.keys(client.rules)) {
    if (!known.has(id)) console.error(`Warning: client config overrides unknown rule ${id}`);
  }
  return rules.map((rule) => {
    const override = client.rules[rule.id];
    if (!override) return rule;
    const next: LoadedRule = {
      ...rule,
      severity: override.severity ?? rule.severity,
      params: { ...rule.params, ...override.params },
    };
    if (override.enabled === false) next.disabledReason = 'turned off in client config';
    return next;
  });
}

/** Loads the enabled packs, checks rule ids are unique, and applies client overrides. */
export async function loadRules(options: {
  rulesDir: string;
  packs: string[];
  client?: ClientConfig;
}): Promise<{ packs: PackDefinition[]; rules: LoadedRule[] }> {
  const packs: PackDefinition[] = [];
  const rules: LoadedRule[] = [];
  const seen = new Map<string, string>();
  for (const name of options.packs) {
    const loaded = await loadPack(options.rulesDir, name);
    packs.push(loaded.pack);
    for (const rule of loaded.rules) {
      const other = seen.get(rule.id);
      if (other) throw new Error(`Rule id ${rule.id} is defined in both ${other} and ${rule.file}`);
      seen.set(rule.id, rule.file);
      rules.push(rule);
    }
  }
  return { packs, rules: applyOverrides(rules, options.client) };
}

/** Fields the enabled rules need, as "Object.Field", for the plan step. */
export function requiredFields(rules: RuleDefinition[]): string[] {
  return [...new Set(rules.flatMap((r) => r.requires.fields))].sort();
}
