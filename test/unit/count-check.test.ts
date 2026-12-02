import { describe, expect, it } from 'vitest';
import { countCheck } from '../../src/source/salesforce/extract.js';

describe('countCheck', () => {
  it('passes an exact match', () => {
    expect(countCheck({ expected: 10, expectedAfter: 12, extracted: 10 })).toBe('ok');
  });

  it('accepts a count between the before and after counts', () => {
    expect(countCheck({ expected: 10, expectedAfter: 14, extracted: 12 })).toBe(
      'org changed during extraction',
    );
    expect(countCheck({ expected: 14, expectedAfter: 10, extracted: 10 })).toBe(
      'org changed during extraction',
    );
  });

  it('flags counts outside that range', () => {
    expect(countCheck({ expected: 10, expectedAfter: 10, extracted: 9 })).toBe('mismatch');
    expect(countCheck({ expected: 10, expectedAfter: 12, extracted: 13 })).toBe('mismatch');
  });

  it('is unknown without counts', () => {
    expect(countCheck({ extracted: 5 })).toBe('unknown');
  });
});
