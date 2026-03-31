import { describe, expect, it, vi } from 'vitest';
import { createCompanySnapshot } from '@/src/services/screening';
import { createOpenAiResearchEstimator } from '@/src/services/screening/openai-research';

describe('createOpenAiResearchEstimator', () => {
  it('uses gpt-5-mini with web_search to estimate npin after strong indicators', async () => {
    const responsesCreate = vi.fn(async () => ({
      output_text: JSON.stringify({
        estimatedNpinRatio: 0.04,
        summary: 'Web results suggest a small but non-zero gambling-adjacent revenue stream.'
      })
    }));

    const estimator = createOpenAiResearchEstimator({
      model: 'gpt-5-mini',
      apiKey: 'test-key',
      client: {
        responses: {
          create: responsesCreate
        }
      }
    });

    const result = await estimator.estimate(
      createCompanySnapshot({
        transcriptText: 'Management discussed sportsbook expansion.'
      }),
      {
        hasStrongIndicators: true,
        indicators: [
          {
            label: 'gambling',
            evidence: 'sportsbook expansion',
            confidence: 0.86
          }
        ]
      }
    );

    expect(responsesCreate).toHaveBeenCalledTimes(1);
    expect(responsesCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gpt-5-mini',
        tools: [expect.objectContaining({ type: 'web_search' })]
      })
    );
    const request = responsesCreate.mock.calls[0]?.[0] as { input?: string };
    expect(request.input).toContain('You are a Shariah screening revenue estimation analyst');
    expect(request.input).toContain('Focus only on the company\'s own revenue and income streams');
    expect(request.input).toContain('Use web research only');
    expect(request.input).toContain('Layer A');
    expect(request.input).toContain('Layer B');
    expect(request.input).toContain('If evidence is weak, return 0');
    expect(result).toEqual({
      estimatedNpinRatio: 0.04,
      summary: 'Web results suggest a small but non-zero gambling-adjacent revenue stream.'
    });
  });
});
