import { describe, expect, it } from 'vitest';
import { createEnv } from '@/src/config/env';

describe('createEnv', () => {
  it('reads OpenAI and FMP credentials from environment-like input', () => {
    const loaded = createEnv({
      FMP_API_KEY: 'fmp_test_key',
      FMP_BASE_URL: 'https://example.com/api',
      OPENAI_API_KEY: 'openai_test_key',
      SCREENING_OPENAI_MODEL: 'gpt-4.1-mini'
    });

    expect(loaded.fmpApiKey).toBe('fmp_test_key');
    expect(loaded.fmpBaseUrl).toBe('https://example.com/api');
    expect(loaded.openAiApiKey).toBe('openai_test_key');
    expect(loaded.screeningOpenAiModel).toBe('gpt-4.1-mini');
  });
});
