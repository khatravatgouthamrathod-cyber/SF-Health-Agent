import { z } from 'zod';

export const SEVERITIES = ['Critical', 'High', 'Medium', 'Low'] as const;
export const CATEGORIES = [
  'Completeness',
  'Validity',
  'Consistency',
  'Referential integrity',
  'Duplicates',
  'Reconciliation',
  'Staleness',
] as const;

export type Severity = (typeof SEVERITIES)[number];
export type Category = (typeof CATEGORIES)[number];

const qualifiedField = z.string().regex(/^\w+\.\w+$/, 'must be Object.Field');

/** One rule file (ARCHITECTURE.md §9.2). */
export const ruleSchema = z
  .object({
    id: z.string().regex(/^[A-Z]{2,4}-\d{2,3}$/, 'must look like OPP-01'),
    version: z.number().int().positive(),
    status: z.enum(['approved', 'draft', 'proposed']),
    title: z.string().min(1),
    layer: z.string().min(1),
    object: z.string().min(1),
    severity: z.enum(SEVERITIES),
    category: z.enum(CATEGORIES),
    why: z.string().min(1),
    requires: z
      .object({
        objects: z.array(z.string()).default([]),
        fields: z.array(qualifiedField).default([]),
        features: z.array(z.string()).default([]),
      })
      .strict(),
    params: z.record(z.string(), z.unknown()).default({}),
    population: z.string().min(1),
    failures: z.string().min(1),
  })
  .strict();

export type RuleDefinition = z.infer<typeof ruleSchema>;

/** pack.yaml */
export const packSchema = z
  .object({
    name: z.string().min(1),
    version: z.string().min(1),
    description: z.string().min(1),
  })
  .strict();

export type PackDefinition = z.infer<typeof packSchema>;

/** A rule as loaded for a run: its pack, plus any client override applied. */
export interface LoadedRule extends RuleDefinition {
  pack: string;
  file: string;
  /** Set when the client config turned the rule off. */
  disabledReason?: string;
}

export interface RuleResult {
  ruleId: string;
  pack: string;
  status: 'passed' | 'failed' | 'skipped' | 'error';
  /** Only approved rules feed the health score; draft rules are reported, not scored. */
  scored: boolean;
  population: number;
  failed: number;
  passRate: number | null;
  skipReason?: string;
  error?: string;
  durationMs: number;
}
