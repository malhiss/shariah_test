import { describe, expect, it } from 'vitest';
import { resolveReportDate } from '@/src/services/screening/common';

describe('resolveReportDate', () => {
  it('returns the provided report date when valid', () => {
    expect(resolveReportDate('2024-12-31', new Date('2026-03-24T00:00:00.000Z'))).toBe(
      '2024-12-31'
    );
  });

  it('defaults to today when report date is missing', () => {
    expect(resolveReportDate(undefined, new Date('2026-03-24T10:00:00.000Z'))).toBe('2026-03-24');
  });
});
