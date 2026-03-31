const readString = (value: string | undefined): string => value?.trim() ?? '';

export const createEnv = (source: Record<string, string | undefined>) => ({
  fmpApiKey: readString(source.FMP_API_KEY),
  fmpBaseUrl: readString(source.FMP_BASE_URL) || 'https://financialmodelingprep.com/stable',
  openAiApiKey: readString(source.OPENAI_API_KEY),
  screeningOpenAiModel: readString(source.SCREENING_OPENAI_MODEL) || 'gpt-5-mini'
});

export const env = createEnv(process.env);
