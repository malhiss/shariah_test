import { resolveReportDate } from '@/src/services/screening/common';
import { defaultScreeningDependencies } from '@/src/services/screening/defaults';
import { screenCompany as screenCompanyInternal } from '@/src/services/screening/engine';
import { fetchCompanySnapshot } from '@/src/services/screening/fmp-client';
import type {
  CompanySnapshot,
  ScreeningDependencies,
  ScreeningResult
} from '@/src/services/screening/types';

export * from '@/src/services/screening/types';

const defaultSnapshot: CompanySnapshot = {
  symbol: 'TEST',
  company: 'Test Company',
  sector: 'Technology',
  industry: 'Software',
  securityType: 'Common Stock',
  exchange: 'NASDAQ',
  country: 'US',
  description: 'Synthetic company snapshot for tests.',
  marketCap: 1000,
  totalAssets: 900,
  totalDebt: 100,
  cashAndShortTermInvestments: 50,
  longTermInvestments: 25,
  revenue: 1000,
  interestIncome: 0,
  nonOperatingIncomeExcludingInterest: 0,
  transcriptText: null,
  sourceMeta: {}
};

export const createCompanySnapshot = (
  overrides: Partial<CompanySnapshot> = {}
): CompanySnapshot => ({
  ...defaultSnapshot,
  ...overrides
});

export const screenCompany = async (
  snapshot: CompanySnapshot,
  dependencies: ScreeningDependencies = defaultScreeningDependencies
): Promise<ScreeningResult> => screenCompanyInternal(snapshot, dependencies);

export const screenTicker = async (
  ticker: string,
  reportDate?: string,
  dependencies: ScreeningDependencies = defaultScreeningDependencies
): Promise<ScreeningResult> => {
  const snapshot = await fetchCompanySnapshot(ticker, resolveReportDate(reportDate));
  return screenCompany(snapshot, dependencies);
};
