import { normalizeLabel } from '@/src/services/screening/common';
import {
  FORBIDDEN_SECURITY_TYPES,
  FORBIDDEN_SECTORS,
  SCREENING_THRESHOLDS
} from '@/src/services/screening/rules';
import type {
  CompanySnapshot,
  ScreeningDependencies,
  ScreeningResult,
  ScreeningStatus
} from '@/src/services/screening/types';

const forbiddenSectorSet = new Set(FORBIDDEN_SECTORS.map((item) => normalizeLabel(item)));
const forbiddenSecurityTypeSet = new Set(
  FORBIDDEN_SECURITY_TYPES.map((item) => normalizeLabel(item))
);

const buildBaseResult = (snapshot: CompanySnapshot): ScreeningResult => ({
  status: 'compliant',
  purificationRequired: false,
  reasonCodes: [],
  matchedForbiddenSector: null,
  matchedForbiddenSecurityType: null,
  ratios: {
    denominator: null,
    debtRatio: null,
    liquidityRatio: null
  },
  financialNpinRatio: null,
  estimatedNpinRatio: null,
  transcriptIndicators: [],
  researchSummary: null,
  sourceAvailability: {
    securityTypeAvailable: Boolean(snapshot.securityType),
    transcriptAvailable: Boolean(snapshot.transcriptText)
  },
  debugInputs: {
    marketCap: snapshot.marketCap,
    totalAssets: snapshot.totalAssets,
    totalDebt: snapshot.totalDebt,
    cashAndShortTermInvestments: snapshot.cashAndShortTermInvestments,
    longTermInvestments: snapshot.longTermInvestments,
    revenue: snapshot.revenue,
    interestIncome: snapshot.interestIncome,
    nonOperatingIncomeExcludingInterest: snapshot.nonOperatingIncomeExcludingInterest,
    sector: snapshot.sector,
    securityType: snapshot.securityType
  }
});

const finalize = (
  result: ScreeningResult,
  status: ScreeningStatus,
  reasonCode?: string
): ScreeningResult => {
  result.status = status;
  if (reasonCode) result.reasonCodes.push(reasonCode);
  result.purificationRequired = status === 'compliant_with_purification';
  return result;
};

export const screenCompany = async (
  snapshot: CompanySnapshot,
  dependencies: ScreeningDependencies
): Promise<ScreeningResult> => {
  const result = buildBaseResult(snapshot);

  const normalizedSector = normalizeLabel(snapshot.sector);
  if (normalizedSector && forbiddenSectorSet.has(normalizedSector)) {
    result.matchedForbiddenSector = snapshot.sector;
    return finalize(result, 'non_compliant', 'forbidden_sector');
  }

  const normalizedSecurityType = normalizeLabel(snapshot.securityType);
  if (normalizedSecurityType && forbiddenSecurityTypeSet.has(normalizedSecurityType)) {
    result.matchedForbiddenSecurityType = snapshot.securityType;
    return finalize(result, 'non_compliant', 'forbidden_security_type');
  }

  const denominator = Math.max(snapshot.marketCap ?? Number.NaN, snapshot.totalAssets ?? Number.NaN);
  if (!Number.isFinite(denominator) || denominator <= 0) {
    return finalize(result, 'manual_review_required', 'invalid_denominator');
  }

  if (snapshot.revenue == null || snapshot.revenue <= 0) {
    return finalize(result, 'manual_review_required', 'invalid_revenue');
  }

  result.ratios.denominator = denominator;

  const debtRatio = (snapshot.totalDebt ?? 0) / denominator;
  result.ratios.debtRatio = debtRatio;
  if (debtRatio > SCREENING_THRESHOLDS.leverage) {
    return finalize(result, 'non_compliant', 'debt_ratio_threshold');
  }

  const liquidityNumerator =
    (snapshot.cashAndShortTermInvestments ?? 0) + (snapshot.longTermInvestments ?? 0);
  const liquidityRatio = liquidityNumerator / denominator;
  result.ratios.liquidityRatio = liquidityRatio;
  if (liquidityRatio > SCREENING_THRESHOLDS.liquidity) {
    return finalize(result, 'non_compliant', 'liquidity_ratio_threshold');
  }

  const financialNpinRatio =
    ((snapshot.interestIncome ?? 0) +
      Math.max(snapshot.nonOperatingIncomeExcludingInterest ?? 0, 0)) /
    snapshot.revenue;
  result.financialNpinRatio = financialNpinRatio;
  if (financialNpinRatio >= SCREENING_THRESHOLDS.npin) {
    return finalize(result, 'non_compliant', 'financial_npin_threshold');
  }

  if (!snapshot.transcriptText) {
    if (financialNpinRatio > 0) {
      return finalize(result, 'compliant_with_purification', 'financial_purification_required');
    }
    return finalize(result, 'compliant', 'quantitative_pass');
  }

  const transcriptAnalysis = await dependencies.transcript.analyze(snapshot);
  result.transcriptIndicators = transcriptAnalysis.indicators;

  if (!transcriptAnalysis.hasStrongIndicators) {
    if (financialNpinRatio > 0) {
      return finalize(result, 'compliant_with_purification', 'financial_purification_required');
    }
    return finalize(result, 'compliant', 'quantitative_pass');
  }

  try {
    const researchEstimate = await dependencies.research.estimate(snapshot, transcriptAnalysis);
    if (!researchEstimate) {
      if (financialNpinRatio > 0) {
        return finalize(result, 'compliant_with_purification', 'financial_purification_required');
      }
      return finalize(result, 'compliant', 'quantitative_pass');
    }

    result.estimatedNpinRatio = researchEstimate.estimatedNpinRatio;
    result.researchSummary = researchEstimate.summary;

    if (researchEstimate.estimatedNpinRatio >= SCREENING_THRESHOLDS.npin) {
      return finalize(result, 'non_compliant', 'estimated_npin_threshold');
    }

    if (researchEstimate.estimatedNpinRatio > 0) {
      return finalize(result, 'compliant_with_purification', 'estimated_purification_required');
    }
  } catch {
    return finalize(result, 'manual_review_required', 'research_estimation_unavailable');
  }

  if (financialNpinRatio > 0) {
    return finalize(result, 'compliant_with_purification', 'financial_purification_required');
  }

  return finalize(result, 'compliant', 'quantitative_pass');
};
