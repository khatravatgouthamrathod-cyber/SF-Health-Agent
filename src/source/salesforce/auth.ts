import { Org, type Connection } from '@salesforce/core';

export interface InstalledPackage {
  namespace: string;
  version: string;
}

export interface OrgIdentity {
  alias: string;
  orgId: string;
  username: string;
  userId: string;
  userDisplayName: string;
  instanceUrl: string;
  apiVersion: string;
  packages: InstalledPackage[];
  hasCPQ: boolean;
  hasBilling: boolean;
}

export interface InstalledPackageRecord {
  SubscriberPackage?: { NamespacePrefix?: string | null } | null;
  SubscriberPackageVersion?: {
    MajorVersion?: number | null;
    MinorVersion?: number | null;
  } | null;
}

/** Error raised for connector problems; the message tells the user what to do next. */
export class ConnectorError extends Error {
  override name = 'ConnectorError';
}

export function detectPackages(records: InstalledPackageRecord[]) {
  const packages: InstalledPackage[] = records
    .filter((r) => r.SubscriberPackage?.NamespacePrefix)
    .map((r) => ({
      namespace: r.SubscriberPackage!.NamespacePrefix!,
      version: `${r.SubscriberPackageVersion?.MajorVersion ?? '?'}.${r.SubscriberPackageVersion?.MinorVersion ?? '?'}`,
    }))
    .sort((a, b) => a.namespace.localeCompare(b.namespace));
  const namespaces = new Set(packages.map((p) => p.namespace.toLowerCase()));
  return { packages, hasCPQ: namespaces.has('sbqq'), hasBilling: namespaces.has('blng') };
}

function loginCommand(alias: string): string {
  return `sf org login web --alias ${alias} --instance-url https://<your-domain>.my.salesforce.com --client-id <consumer key>`;
}

/** Turns a raw login or connection error into an actionable message. */
export function describeAuthError(alias: string, error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  const message = error instanceof Error ? error.message : String(error);

  if (/NamedOrgNotFound|NoAuthInfoFound|AuthInfoNotFound/i.test(name + ' ' + message)) {
    return `No Salesforce login found for alias "${alias}".\nRun: ${loginCommand(alias)}`;
  }
  if (/invalid_grant|expired|refresh token|INVALID_SESSION_ID/i.test(name + ' ' + message)) {
    return `The saved login for "${alias}" has expired or was revoked.\nRun: ${loginCommand(alias)}`;
  }
  if (/API_DISABLED_FOR_ORG|API_CURRENTLY_DISABLED/i.test(name + ' ' + message)) {
    return `API access is disabled for the user behind "${alias}". The running user needs the "API Enabled" permission.`;
  }
  return `Could not connect to "${alias}": ${message}`;
}

/** Opens a connection from a saved sf CLI alias. Never asks for, stores or logs credentials. */
export async function connect(
  alias: string,
  apiVersion: string,
): Promise<{ org: Org; conn: Connection }> {
  try {
    const org = await Org.create({ aliasOrUsername: alias });
    const conn = org.getConnection(); // token refresh handled by the library
    conn.setApiVersion(apiVersion === 'auto' ? await conn.retrieveMaxApiVersion() : apiVersion);
    return { org, conn };
  } catch (error) {
    throw new ConnectorError(describeAuthError(alias, error));
  }
}

/**
 * Pre-flight: confirms the login works and reports org, user, API version and packages.
 * Returns the open connection so later steps can reuse it.
 */
export async function checkAuth(
  alias: string,
  apiVersion: string,
): Promise<{ identity: OrgIdentity; conn: Connection }> {
  const { org, conn } = await connect(alias, apiVersion);

  let user;
  try {
    user = await conn.identity();
  } catch (error) {
    throw new ConnectorError(describeAuthError(alias, error));
  }
  console.log(`Connected to ${conn.instanceUrl} as ${user.username}`);

  let packageRecords: InstalledPackageRecord[];
  try {
    const result = await conn.tooling.query<InstalledPackageRecord>(
      'SELECT SubscriberPackage.NamespacePrefix, SubscriberPackageVersion.MajorVersion, ' +
        'SubscriberPackageVersion.MinorVersion FROM InstalledSubscriberPackage',
    );
    packageRecords = result.records;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ConnectorError(
      `Could not read installed packages from the Tooling API: ${message}\n` +
        'The running user needs the "View Setup and Configuration" permission.',
    );
  }

  const identity: OrgIdentity = {
    alias,
    orgId: org.getOrgId(),
    username: user.username,
    userId: user.user_id,
    userDisplayName: user.display_name,
    instanceUrl: conn.instanceUrl,
    apiVersion: conn.getApiVersion(),
    ...detectPackages(packageRecords),
  };
  return { identity, conn };
}
