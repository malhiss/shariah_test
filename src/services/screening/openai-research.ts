import OpenAI from 'openai';
import type {
  CompanySnapshot,
  ResearchEstimateResult,
  TranscriptAnalysisResult
} from '@/src/services/screening/types';

interface ResponsesClient {
  responses: {
    create: (request: Record<string, unknown>) => Promise<{ output_text?: string | null }>;
  };
}

interface OpenAiResearchEstimatorOptions {
  apiKey: string;
  model: string;
  client?: ResponsesClient;
}

const buildPrompt = (
  snapshot: CompanySnapshot,
  analysis: TranscriptAnalysisResult
): string => `
You are a Shariah screening revenue estimation analyst for an Islamic asset management firm.

You may use web access tools.

Objective:
Estimate what percentage of the company's total revenue comes from non-permissible business lines or income.
Focus only on the company's own revenue and income streams, not what customers may do using the company's products.

Company:
- Symbol: ${snapshot.symbol}
- Company: ${snapshot.company ?? 'Unknown'}
- Sector: ${snapshot.sector ?? 'Unknown'}
- Industry: ${snapshot.industry ?? 'Unknown'}
- Description: ${snapshot.description ?? 'Unknown'}

Transcript indicators:
${analysis.indicators
  .map(
    (indicator) =>
      `- ${indicator.label}: ${indicator.evidence} (confidence ${indicator.confidence})`
  )
  .join('\n')}

Core scope:
- Review both operating revenue and company-owned income lines outside segment revenue when disclosed.
- This includes items such as other income, other net, non-operating income, finance income, investment income, treasury income, float income, bank interest, dividend income, receivables income, gains on debt or marketable securities, derivative gains, fair value remeasurements, pension or benefit-plan income, and similar company-owned lines.
- If authoritative sources show company-owned income through captive finance, private-label credit, marketplace finance, mortgage activity, trust income, or similar structures, include it if it is part of the company's own revenue or earnings mix.

Shariah interpretation:
- When something is non-permissible, explain the basis in plain language using terms such as riba, maysir, khamr, pork, conventional insurance or reinsurance under gharar, explicit weapons or munitions, and lethal targeting when relevant.

Dual-use treatment:
- Many products and services are dual-use and are not haram by default.
- Do not classify revenue as haram merely because customers operate in haram sectors, customers are government or defense, or the product is general-purpose.
- Attribute haram only to dedicated haram lines or to an evidenced and defensible allocation for ambiguous end-use.

Estimation method:
- Layer A: certain or clearly haram revenue. Include only explicitly dedicated haram business lines or explicitly lethal or offensive combat enablement. Layer A anchors the lower bound.
- Layer B: plausible allocation for ambiguous end-use. Use only when end-use is ambiguous but plausible haram allocation exists.
- Use web research only to verify whether the company appears to engage in the flagged non-compliant activities and to triangulate a reasonable estimate.
- Before finalizing, do a broad review for segment revenue, other income, other net, non-operating income, finance income, investment income, gains, fair value changes, derivative activity, treasury activity, benefit-plan income, insurance-related income, trust income, receivables income, discontinued operations, and unconsolidated entity earnings.
- If evidence is weak, return 0.

Task:
1. Use web research only.
2. Estimate the likely non-permissible income ratio as a decimal between 0 and 1.
3. Return strict JSON with shape:
{
  "estimatedNpinRatio": number,
  "summary": string
}
4. Keep the summary concise and evidence-based.
5. If evidence is weak, return 0 for the ratio and explain briefly.
6. Return JSON only.
`.trim();

const parseResearchEstimate = (value: string | null | undefined): ResearchEstimateResult | null => {
  if (!value) return null;

  try {
    const parsed = JSON.parse(value) as unknown;
    const record =
      parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    const ratio =
      typeof record?.estimatedNpinRatio === 'number' && Number.isFinite(record.estimatedNpinRatio)
        ? record.estimatedNpinRatio
        : null;
    const summary = typeof record?.summary === 'string' ? record.summary : null;

    if (ratio == null || summary == null) return null;

    return {
      estimatedNpinRatio: ratio,
      summary
    };
  } catch {
    return null;
  }
};

export const createOpenAiResearchEstimator = (
  options: OpenAiResearchEstimatorOptions
): {
  estimate: (
    snapshot: CompanySnapshot,
    analysis: TranscriptAnalysisResult
  ) => Promise<ResearchEstimateResult | null>;
} => {
  const client =
    options.client ??
    new OpenAI({
      apiKey: options.apiKey
    });

  return {
    async estimate(
      snapshot: CompanySnapshot,
      analysis: TranscriptAnalysisResult
    ): Promise<ResearchEstimateResult | null> {
      if (!analysis.hasStrongIndicators || analysis.indicators.length === 0) return null;

      const response = await client.responses.create({
        model: options.model,
        tools: [{ type: 'web_search' }],
        input: buildPrompt(snapshot, analysis)
      });

      return parseResearchEstimate(response.output_text);
    }
  };
};
