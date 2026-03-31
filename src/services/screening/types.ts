export type ScreeningStatus =
  | 'non_compliant'
  | 'compliant'
  | 'compliant_with_purification'
  | 'manual_review_required';

export interface CompanySnapshot {
  symbol: string;
  company: string | null;
  sector: string | null;
  industry: string | null;
  securityType: string | null;
  exchange: string | null;
  country: string | null;
  description: string | null;
  marketCap: number | null;
  totalAssets: number | null;
  totalDebt: number | null;
  cashAndShortTermInvestments: number | null;
  longTermInvestments: number | null;
  revenue: number | null;
  interestIncome: number | null;
  nonOperatingIncomeExcludingInterest: number | null;
  transcriptText: string | null;
  sourceMeta?: Record<string, unknown>;
}

export interface TranscriptIndicator {
  label: string;
  evidence: string;
  confidence: number;
}

export interface TranscriptAnalysisResult {
  hasStrongIndicators: boolean;
  indicators: TranscriptIndicator[];
}

export interface ResearchEstimateResult {
  estimatedNpinRatio: number;
  summary: string;
}

export interface ScreeningDependencies {
  transcript: {
    analyze: (snapshot: CompanySnapshot) => Promise<TranscriptAnalysisResult>;
  };
  research: {
    estimate: (
      snapshot: CompanySnapshot,
      analysis: TranscriptAnalysisResult
    ) => Promise<ResearchEstimateResult | null>;
  };
}

export interface ScreeningResult {
  status: ScreeningStatus;
  purificationRequired: boolean;
  reasonCodes: string[];
  matchedForbiddenSector: string | null;
  matchedForbiddenSecurityType: string | null;
  ratios: {
    denominator: number | null;
    debtRatio: number | null;
    liquidityRatio: number | null;
  };
  financialNpinRatio: number | null;
  estimatedNpinRatio: number | null;
  transcriptIndicators: TranscriptIndicator[];
  researchSummary: string | null;
  sourceAvailability: {
    securityTypeAvailable: boolean;
    transcriptAvailable: boolean;
  };
  debugInputs: {
    marketCap: number | null;
    totalAssets: number | null;
    totalDebt: number | null;
    cashAndShortTermInvestments: number | null;
    longTermInvestments: number | null;
    revenue: number | null;
    interestIncome: number | null;
    nonOperatingIncomeExcludingInterest: number | null;
    sector: string | null;
    securityType: string | null;
  };
}
