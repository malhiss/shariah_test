import { env } from '@/src/config/env';
import { createOpenAiResearchEstimator } from '@/src/services/screening/openai-research';
import { createOpenAiTranscriptAnalyzer } from '@/src/services/screening/openai-transcript';
import type {
  CompanySnapshot,
  ResearchEstimateResult,
  ScreeningDependencies,
  TranscriptAnalysisResult,
  TranscriptIndicator
} from '@/src/services/screening/types';

const indicatorCatalog: Array<{ label: string; keyword: RegExp }> = [
  { label: 'alcohol', keyword: /\balcohol|winer|distiller|brewery\b/i },
  { label: 'gambling', keyword: /\bgambling|casino|sportsbook|betting\b/i },
  { label: 'tobacco', keyword: /\btobacco|cigarette|nicotine|vape\b/i },
  { label: 'banking', keyword: /\bbanking|mortgage|lending|interest spread\b/i },
  { label: 'insurance', keyword: /\binsurance|reinsurance\b/i }
];

const buildIndicator = (label: string, text: string, keyword: RegExp): TranscriptIndicator | null => {
  const match = text.match(keyword);
  if (!match) return null;
  return {
    label,
    evidence: match[0],
    confidence: 0.75
  };
};

export const defaultTranscriptAnalyzer = {
  async analyze(snapshot: CompanySnapshot): Promise<TranscriptAnalysisResult> {
    const text = snapshot.transcriptText ?? '';
    const indicators = indicatorCatalog
      .map((item) => buildIndicator(item.label, text, item.keyword))
      .filter((item): item is TranscriptIndicator => item !== null);

    return {
      hasStrongIndicators: indicators.length > 0,
      indicators
    };
  }
};

export const defaultResearchEstimator = {
  async estimate(): Promise<ResearchEstimateResult | null> {
    return null;
  }
};

const useOpenAi = Boolean(env.openAiApiKey && env.screeningOpenAiModel);

const transcriptAnalyzer =
  useOpenAi
    ? createOpenAiTranscriptAnalyzer({
        apiKey: env.openAiApiKey,
        model: env.screeningOpenAiModel
      })
    : defaultTranscriptAnalyzer;

const researchEstimator =
  env.openAiApiKey && env.screeningOpenAiModel
    ? createOpenAiResearchEstimator({
        apiKey: env.openAiApiKey,
        model: env.screeningOpenAiModel
      })
    : defaultResearchEstimator;

export const defaultScreeningDependencies: ScreeningDependencies = {
  transcript: transcriptAnalyzer,
  research: researchEstimator
};
