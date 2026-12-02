import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';

const severity = z.enum(['Critical', 'High', 'Medium', 'Low']);

export const configSchema = z.object({
  apiVersion: z.union([z.literal('auto'), z.string().regex(/^\d+\.0$/)]),
  window: z.object({
    years: z.number().int().positive(),
    includeActiveOlder: z.boolean(),
    start: z.string().date().optional(),
  }),
  packs: z.array(z.string()).min(1),
  limits: z.object({
    apiFloorPct: z.number().min(0).max(100),
    bulkConcurrency: z.number().int().positive(),
    ruleTimeoutSec: z.number().positive(),
    maxStoredFailuresPerRule: z.number().int().positive(),
  }),
  scoring: z.object({
    weights: z.record(severity, z.number().nonnegative()),
    rag: z.object({ green: z.number(), amber: z.number() }),
    critical: z.object({
      anyFailureCapsAt: z.enum(['Amber', 'Red']),
      redAboveFailurePct: z.number().nonnegative(),
    }),
  }),
  report: z.object({
    brandName: z.string(),
    logoPath: z.string(),
    excelMaxRowsPerTab: z.number().int().positive(),
  }),
  ai: z.object({
    enabled: z.boolean(),
    model: z.string(),
    allowRecordSamples: z.boolean(),
    maskFields: z.array(z.string()),
  }),
});

export const clientConfigSchema = z.object({
  client: z.string().min(1),
  orgAlias: z.string().min(1).optional(),
  rules: z
    .record(
      z.string(),
      z.object({
        enabled: z.boolean().optional(),
        severity: severity.optional(),
        params: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .default({}),
  statusMap: z.record(z.string(), z.array(z.string())).default({}),
});

export type Config = z.infer<typeof configSchema>;
export type ClientConfig = z.infer<typeof clientConfigSchema>;

export interface LoadedConfig {
  config: Config;
  client?: ClientConfig;
}

type Plain = Record<string, unknown>;

function isPlainObject(value: unknown): value is Plain {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Objects merge key by key; arrays and scalars from the override replace the base.
export function deepMerge(base: Plain, override: Plain): Plain {
  const out: Plain = { ...base };
  for (const [key, value] of Object.entries(override)) {
    const current = out[key];
    out[key] = isPlainObject(current) && isPlainObject(value) ? deepMerge(current, value) : value;
  }
  return out;
}

async function readYaml(file: string): Promise<Plain> {
  const parsed: unknown = parse(await readFile(file, 'utf8'));
  if (parsed == null) return {};
  if (!isPlainObject(parsed)) throw new Error(`${file} must contain a YAML mapping`);
  return parsed;
}

function formatIssues(file: string, error: z.ZodError): string {
  const lines = error.issues.map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`);
  return `Invalid config in ${file}:\n${lines.join('\n')}`;
}

/**
 * Loads config/default.yaml, plus config/clients/<client>.yaml when a client is given.
 * `overrides` (e.g. from CLI flags) are merged over the defaults before validation.
 */
export async function loadConfig(
  options: { configDir?: string; client?: string; overrides?: Plain } = {},
) {
  const configDir = options.configDir ?? path.resolve('config');
  const defaultFile = path.join(configDir, 'default.yaml');
  const raw = deepMerge(await readYaml(defaultFile), options.overrides ?? {});

  const parsed = configSchema.safeParse(raw);
  if (!parsed.success) throw new Error(formatIssues(defaultFile, parsed.error));
  const result: LoadedConfig = { config: parsed.data };

  if (options.client) {
    const clientFile = path.join(configDir, 'clients', `${options.client}.yaml`);
    if (!existsSync(clientFile)) {
      throw new Error(
        `No client config at ${clientFile}. Copy config/clients/example.yaml and edit it.`,
      );
    }
    const client = clientConfigSchema.safeParse(await readYaml(clientFile));
    if (!client.success) throw new Error(formatIssues(clientFile, client.error));
    result.client = client.data;
  }

  return result;
}
