import OpenAI from 'openai';
import type { CompanySnapshot, TranscriptAnalysisResult } from '@/src/services/screening/types';

interface ResponsesClient {
  responses: {
    create: (request: Record<string, unknown>) => Promise<{ output_text?: string | null }>;
  };
}

interface OpenAiTranscriptAnalyzerOptions {
  apiKey: string;
  model: string;
  client?: ResponsesClient;
}

const fallbackResult: TranscriptAnalysisResult = {
  hasStrongIndicators: false,
  indicators: []
};

const buildPrompt = (snapshot: CompanySnapshot): string => `
You are a highly accurate financial and Shariah compliance analyst for an Islamic asset management firm.

Do not use web access tools or any external knowledge.
Evaluate this company only from the transcript text and company details provided below.

Company:
- Symbol: ${snapshot.symbol}
- Company: ${snapshot.company ?? 'Unknown'}
- Sector: ${snapshot.sector ?? 'Unknown'}
- Industry: ${snapshot.industry ?? 'Unknown'}
- Description: ${snapshot.description ?? 'Unknown'}

Core Shariah focus:
Assess whether the company itself is:
- earning non-permissible income
- operating in non-permissible sectors
- clearly structured as a conventional interest-based financial institution

Treat these as red flags only when they refer to the company's own business or income:
- interest-based income and lending, including interest income, financing income, margin lending, interest on loans or deposits, or interest from conventional bonds or T-bills
- conventional financial services, including commercial banking, investment banking, brokerage earning interest, conventional asset management, or interest-based money market funds
- conventional insurance and reinsurance
- alcohol, pork, gambling, tobacco, adult entertainment
- weapons manufacturing or arms trading where defense or lethal systems are a core business line
- speculative proprietary trading for profit

Interpretation rules:
- focus on the company itself, not just its clients or end users
- clients in haram sectors are caution signals, not automatic fail signals
- interest income can be a caution or strong signal depending on clarity
- interest expense alone is not haram income
- captive finance or customer financing is caution unless the transcript clearly shows interest income is a core earnings driver
- defense should only be treated as a strong signal when lethal military or defense systems are clearly a core business line
- If unclear, choose caution rather than inventing facts
- if the transcript is very thin, return no strong indicators unless there is still a clearly stated red flag

Task:
1. Read the earnings transcript carefully.
2. Identify only strong company-level indicators of non-compliant activities or income.
3. When the evidence is only cautionary or unclear, do not mark a strong indicator.
4. Return strict JSON with shape:
{
  "hasStrongIndicators": boolean,
  "indicators": [
    {
      "label": string,
      "evidence": string,
      "confidence": number
    }
  ]
}
5. Keep evidence snippets short and quote only the minimal relevant phrase.
6. If there are no strong indicators, return false with an empty indicators array.
7. Do not use any text outside the JSON object.

Transcript:
${snapshot.transcriptText ?? ''}
`.trim();

const parseAnalysis = (value: string | null | undefined): TranscriptAnalysisResult => {
  if (!value) return fallbackResult;

  try {
    const parsed = JSON.parse(value) as unknown;
    const record =
      parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    const rawIndicators = Array.isArray(record?.indicators) ? record.indicators : [];
    const indicators = Array.isArray(record?.indicators)
      ? rawIndicators
        .filter((item) => Boolean(item && typeof item === 'object'))
          .map((item) => {
            const indicatorRecord = item as Record<string, unknown>;
            return {
              label: typeof indicatorRecord.label === 'string' ? indicatorRecord.label : 'unknown',
              evidence:
                typeof indicatorRecord.evidence === 'string' ? indicatorRecord.evidence : '',
              confidence:
                typeof indicatorRecord.confidence === 'number' &&
                Number.isFinite(indicatorRecord.confidence)
                  ? indicatorRecord.confidence
                  : 0.5
            };
          })
          .filter((item) => item.evidence)
      : [];

    return {
      hasStrongIndicators: Boolean(record?.hasStrongIndicators) && indicators.length > 0,
      indicators
    };
  } catch {
    return fallbackResult;
  }
};

export const createOpenAiTranscriptAnalyzer = (
  options: OpenAiTranscriptAnalyzerOptions
): { analyze: (snapshot: CompanySnapshot) => Promise<TranscriptAnalysisResult> } => {
  const client =
    options.client ??
    new OpenAI({
      apiKey: options.apiKey
    });

  return {
    async analyze(snapshot: CompanySnapshot): Promise<TranscriptAnalysisResult> {
      if (!snapshot.transcriptText?.trim()) return fallbackResult;

      const response = await client.responses.create({
        model: options.model,
        input: buildPrompt(snapshot)
      });

      return parseAnalysis(response.output_text);
    }
  };
};
