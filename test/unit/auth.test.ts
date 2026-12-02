import { describe, expect, it } from 'vitest';
import { describeAuthError, detectPackages } from '../../src/source/salesforce/auth.js';

function namedError(name: string, message: string) {
  const error = new Error(message);
  error.name = name;
  return error;
}

describe('detectPackages', () => {
  it('detects CPQ and Billing and formats versions', () => {
    const result = detectPackages([
      {
        SubscriberPackage: { NamespacePrefix: 'SBQQ' },
        SubscriberPackageVersion: { MajorVersion: 254, MinorVersion: 3 },
      },
      {
        SubscriberPackage: { NamespacePrefix: 'blng' },
        SubscriberPackageVersion: { MajorVersion: 252, MinorVersion: 1 },
      },
    ]);
    expect(result.hasCPQ).toBe(true);
    expect(result.hasBilling).toBe(true);
    expect(result.packages).toEqual([
      { namespace: 'blng', version: '252.1' },
      { namespace: 'SBQQ', version: '254.3' },
    ]);
  });

  it('reports neither package when absent and ignores packages without a namespace', () => {
    const result = detectPackages([
      { SubscriberPackage: { NamespacePrefix: null } },
      { SubscriberPackage: { NamespacePrefix: 'dlrs' }, SubscriberPackageVersion: null },
    ]);
    expect(result).toEqual({
      packages: [{ namespace: 'dlrs', version: '?.?' }],
      hasCPQ: false,
      hasBilling: false,
    });
  });
});

describe('describeAuthError', () => {
  it('tells the user to log in when the alias is unknown', () => {
    const message = describeAuthError(
      'acme-prod',
      namedError('NamedOrgNotFoundError', 'No authorization information found for acme-prod.'),
    );
    expect(message).toContain('No Salesforce login found for alias "acme-prod"');
    expect(message).toContain('sf org login web --alias acme-prod');
  });

  it('tells the user to log in again when the token has expired', () => {
    const message = describeAuthError(
      'acme-prod',
      namedError('invalid_grant', 'expired access/refresh token'),
    );
    expect(message).toContain('expired or was revoked');
    expect(message).toContain('sf org login web --alias acme-prod');
  });

  it('explains a disabled API permission', () => {
    const message = describeAuthError(
      'acme-prod',
      namedError('API_DISABLED_FOR_ORG', 'API is not enabled for this Organization or Partner'),
    );
    expect(message).toContain('API Enabled');
  });

  it('falls back to the raw message for anything else', () => {
    expect(describeAuthError('acme-prod', new Error('socket hang up'))).toBe(
      'Could not connect to "acme-prod": socket hang up',
    );
  });
});
