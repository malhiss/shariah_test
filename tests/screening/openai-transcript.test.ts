import { describe, expect, it, vi } from 'vitest';
import { createCompanySnapshot } from '@/src/services/screening';
import { createOpenAiTranscriptAnalyzer } from '@/src/services/screening/openai-transcript';

describe('createOpenAiTranscriptAnalyzer', () => {
  it('uses gpt-5-mini without web tools and parses structured indicators', async () => {
    const responsesCreate = vi.fn(async () => ({
      output_text: JSON.stringify({
        hasStrongIndicators: true,
        indicators: [
          {
            label: 'gambling',
            evidence: 'management discussed sportsbook expansion',
            confidence: 0.86
          }
        ]
      })
    }));

    const analyzer = createOpenAiTranscriptAnalyzer({
      model: 'gpt-5-mini',
      apiKey: 'test-key',
      client: {
        responses: {
          create: responsesCreate
        }
      }
    });

    const result = await analyzer.analyze(
      createCompanySnapshot({
        transcriptText: 'Management discussed sportsbook expansion.'
      })
    );

    expect(responsesCreate).toHaveBeenCalledTimes(1);
    expect(responsesCreate).toHaveBeenCalledWith(
      expect.not.objectContaining({
        tools: expect.anything()
      })
    );
    expect(responsesCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        model: 'gpt-5-mini'
      })
    );
    const request = responsesCreate.mock.calls[0]?.[0] as { input?: string };
    expect(request.input).toContain('Do not use web access tools or any external knowledge.');
    expect(request.input).toContain("Assess whether the company itself is");
    expect(request.input).toContain('interest expense alone is not haram income');
    expect(request.input).toContain('If unclear, choose caution');
    expect(result.hasStrongIndicators).toBe(true);
    expect(result.indicators[0]?.label).toBe('gambling');
  });
});
