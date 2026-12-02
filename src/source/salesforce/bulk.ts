import { appendFile, writeFile } from 'node:fs/promises';
import type { Connection } from '@salesforce/core';
import { appendAudit } from './api.js';
import { ConnectorError } from './auth.js';

export type JobState = 'UploadComplete' | 'InProgress' | 'JobComplete' | 'Failed' | 'Aborted';

export interface JobInfo {
  id: string;
  state: JobState;
  numberRecordsProcessed?: number;
  errorMessage?: string;
}

const PAGE_SIZE = 100000;

/**
 * Bulk API 2.0 query jobs over raw REST (/jobs/query), so job ids can be kept in the manifest
 * and results re-downloaded on resume. Query jobs only: this client cannot write.
 */
export class BulkQueryClient {
  constructor(
    private readonly conn: Connection,
    private readonly auditFile?: string,
  ) {}

  private url(path: string) {
    return `${this.conn.instanceUrl}/services/data/v${this.conn.getApiVersion()}/jobs/query${path}`;
  }

  private async fetch(path: string, init: RequestInit = {}, retried = false): Promise<Response> {
    const response = await fetch(this.url(path), {
      ...init,
      headers: {
        Authorization: `Bearer ${this.conn.accessToken}`,
        'Content-Type': 'application/json',
        ...init.headers,
      },
    });
    if (response.status === 401 && !retried) {
      await this.conn.refreshAuth();
      return this.fetch(path, init, true);
    }
    if (!response.ok) {
      throw new ConnectorError(
        `Bulk API ${init.method ?? 'GET'} ${path} failed (${response.status}): ${await response.text()}`,
      );
    }
    return response;
  }

  async createJob(soql: string): Promise<JobInfo> {
    await appendAudit(this.auditFile, 'bulk2', soql);
    const response = await this.fetch('', {
      method: 'POST',
      body: JSON.stringify({ operation: 'query', query: soql, lineEnding: 'LF' }),
    });
    return (await response.json()) as JobInfo;
  }

  async getJob(id: string): Promise<JobInfo> {
    return (await (await this.fetch(`/${id}`)).json()) as JobInfo;
  }

  /** Polls with exponential backoff (2 s doubling to 30 s) until the job finishes. */
  async waitForJob(id: string, label: string): Promise<JobInfo> {
    let delay = 2000;
    for (;;) {
      const job = await this.getJob(id);
      if (job.state === 'JobComplete') return job;
      if (job.state === 'Failed' || job.state === 'Aborted') {
        throw new ConnectorError(
          `Bulk job ${id} for ${label} ${job.state}: ${job.errorMessage ?? ''}`,
        );
      }
      await new Promise((r) => setTimeout(r, delay));
      delay = Math.min(delay * 2, 30000);
    }
  }

  /** Downloads every result page to one CSV file (header once). Returns the row count. */
  async downloadResults(id: string, csvFile: string): Promise<number> {
    await writeFile(csvFile, '', 'utf8');
    let locator: string | null = null;
    let rows = 0;
    let first = true;
    do {
      const query: string = `?maxRecords=${PAGE_SIZE}${locator ? `&locator=${locator}` : ''}`;
      const response = await this.fetch(`/${id}/results${query}`, {
        headers: { Accept: 'text/csv' },
      });
      let text = await response.text();
      rows += Number(response.headers.get('Sforce-NumberOfRecords') ?? 0);
      const next = response.headers.get('Sforce-Locator');
      locator = next && next !== 'null' ? next : null;
      if (!first) text = text.slice(text.indexOf('\n') + 1); // later pages repeat the header
      if (text && !text.endsWith('\n')) text += '\n';
      await appendFile(csvFile, text, 'utf8');
      first = false;
    } while (locator);
    return rows;
  }
}
