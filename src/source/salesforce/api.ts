import { appendFile } from 'node:fs/promises';
import type { Connection } from '@salesforce/core';

export interface DescribeField {
  name: string;
  label: string;
  type: string;
  nillable: boolean;
  createable: boolean;
  custom: boolean;
  calculated: boolean;
  referenceTo?: string[] | null;
  picklistValues?: { value: string; label: string; active: boolean }[] | null;
}

export interface DescribeObject {
  name: string;
  label: string;
  custom: boolean;
  queryable: boolean;
  keyPrefix?: string | null;
  fields: DescribeField[];
}

/** Appends one entry to a run's audit log (logs/audit.jsonl). */
export async function appendAudit(auditFile: string | undefined, api: string, text: string) {
  if (!auditFile) return;
  const entry = { at: new Date().toISOString(), api, text };
  await appendFile(auditFile, JSON.stringify(entry) + '\n', 'utf8');
}

/**
 * The read-only subset of the Salesforce API the tool uses. Every call that sends a query
 * to the org is appended to the run's audit log. There is deliberately no write method.
 */
export interface SfApi {
  describeGlobal(): Promise<string[]>;
  describe(object: string): Promise<DescribeObject>;
  /** SOQL via the REST API, following every page. */
  query<T>(soql: string): Promise<T[]>;
  /** Runs a `SELECT COUNT() FROM ...` query and returns the count. */
  count(soql: string): Promise<number>;
  /** SOQL via the Tooling API, following every page. */
  toolingQuery<T>(soql: string): Promise<T[]>;
  /** GET a REST resource relative to /services/data/vXX.0, e.g. "/limits". */
  get<T>(path: string): Promise<T>;
}

interface Page<T> {
  records: T[];
  done: boolean;
  nextRecordsUrl?: string;
}

export function fromConnection(conn: Connection, auditFile?: string): SfApi {
  const audit = (api: string, text: string) => appendAudit(auditFile, api, text);

  return {
    async describeGlobal() {
      await audit('rest', 'describeGlobal');
      const result = await conn.describeGlobal();
      return result.sobjects.map((s) => s.name);
    },
    async describe(object) {
      await audit('rest', `describe ${object}`);
      return (await conn.describe(object)) as unknown as DescribeObject;
    },
    async query<T>(soql: string) {
      await audit('rest', soql);
      let page = (await conn.query(soql)) as unknown as Page<T>;
      const records = [...page.records];
      while (!page.done && page.nextRecordsUrl) {
        page = (await conn.queryMore(page.nextRecordsUrl)) as unknown as Page<T>;
        records.push(...page.records);
      }
      return records;
    },
    async count(soql: string) {
      await audit('rest', soql);
      const result = (await conn.query(soql)) as unknown as { totalSize: number };
      return result.totalSize;
    },
    async toolingQuery<T>(soql: string) {
      await audit('tooling', soql);
      let page = (await conn.tooling.query(soql)) as unknown as Page<T>;
      const records = [...page.records];
      while (!page.done && page.nextRecordsUrl) {
        page = (await conn.tooling.queryMore(page.nextRecordsUrl)) as unknown as Page<T>;
        records.push(...page.records);
      }
      return records;
    },
    async get<T>(path: string) {
      await audit('rest', `GET ${path}`);
      return (await conn.request<T>(path)) as T;
    },
  };
}
