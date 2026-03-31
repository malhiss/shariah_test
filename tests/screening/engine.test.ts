import { describe, expect, it } from 'vitest';
import {
  createCompanySnapshot,
  screenCompany
} from '@/src/services/screening';

describe('screenCompany', () => {
  it('auto-fails when sector is forbidden', async () => {
    const snapshot = createCompanySnapshot({
      sector: 'Gambling',
      securityType: 'Common Stock'
    });

    const result = await screenCompany(snapshot, {
      transcript: { analyze: async () => ({ hasStrongIndicators: false, indicators: [] }) },
      research: { estimate: async () => null }
    });

    expect(result.status).toBe('non_compliant');
    expect(result.matchedForbiddenSector).toBe('Gambling');
    expect(result.reasonCodes).toContain('forbidden_sector');
  });

  it('continues when security type is missing and returns compliant when transcript is unavailable', async () => {
    const snapshot = createCompanySnapshot({
      securityType: null,
      transcriptText: null
    });

    const result = await screenCompany(snapshot, {
      transcript: { analyze: async () => ({ hasStrongIndicators: false, indicators: [] }) },
      research: { estimate: async () => null }
    });

    expect(result.status).toBe('compliant');
    expect(result.sourceAvailability.securityTypeAvailable).toBe(false);
    expect(result.sourceAvailability.transcriptAvailable).toBe(false);
  });

  it('marks compliant with purification when financial npin is positive and below threshold', async () => {
    const snapshot = createCompanySnapshot({
      interestIncome: 20,
      nonOperatingIncomeExcludingInterest: 10,
      revenue: 1000
    });

    const result = await screenCompany(snapshot, {
      transcript: { analyze: async () => ({ hasStrongIndicators: false, indicators: [] }) },
      research: { estimate: async () => null }
    });

    expect(result.status).toBe('compliant_with_purification');
    expect(result.purificationRequired).toBe(true);
    expect(result.financialNpinRatio).toBeCloseTo(0.03);
  });

  it('clamps negative non-operating income to zero in the financial npin ratio', async () => {
    const snapshot = createCompanySnapshot({
      interestIncome: 20,
      nonOperatingIncomeExcludingInterest: -50,
      revenue: 1000,
      transcriptText: null
    });

    const result = await screenCompany(snapshot, {
      transcript: { analyze: async () => ({ hasStrongIndicators: false, indicators: [] }) },
      research: { estimate: async () => null }
    });

    expect(result.financialNpinRatio).toBeCloseTo(0.02);
    expect(result.status).toBe('compliant_with_purification');
  });

  it('fails when estimated npin reaches threshold after transcript indicators and research', async () => {
    const snapshot = createCompanySnapshot({
      transcriptText: 'Management discussed gaming expansion and casino adjacencies.'
    });

    const result = await screenCompany(snapshot, {
      transcript: {
        analyze: async () => ({
          hasStrongIndicators: true,
          indicators: [
            {
              label: 'casino_exposure',
              evidence: 'gaming expansion and casino adjacencies',
              confidence: 0.88
            }
          ]
        })
      },
      research: {
        estimate: async () => ({
          estimatedNpinRatio: 0.06,
          summary: 'Public business descriptions indicate casino-linked revenue exposure.'
        })
      }
    });

    expect(result.status).toBe('non_compliant');
    expect(result.estimatedNpinRatio).toBe(0.06);
    expect(result.reasonCodes).toContain('estimated_npin_threshold');
  });

  it('returns manual review when strong transcript indicators exist but research cannot complete', async () => {
    const snapshot = createCompanySnapshot({
      transcriptText: 'Management discussed a new alcohol distribution joint venture.'
    });

    const result = await screenCompany(snapshot, {
      transcript: {
        analyze: async () => ({
          hasStrongIndicators: true,
          indicators: [
            {
              label: 'alcohol_distribution',
              evidence: 'new alcohol distribution joint venture',
              confidence: 0.91
            }
          ]
        })
      },
      research: {
        estimate: async () => {
          throw new Error('research provider unavailable');
        }
      }
    });

    expect(result.status).toBe('manual_review_required');
    expect(result.reasonCodes).toContain('research_estimation_unavailable');
  });
});
