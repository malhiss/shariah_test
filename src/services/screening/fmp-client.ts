import { env } from '@/src/config/env';
import {
  normalizeDate,
  toNumberOrNull,
  toStringSafe,
  toUpperTicker
} from '@/src/services/screening/common';
import type { CompanySnapshot } from '@/src/services/screening/types';

type JsonRecord = Record<string, unknown>;

const asRecord = (value: unknown): JsonRecord =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as JsonRecord) : {};

const requestJson = async <T>(url: string): Promise<T> => {
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store'
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`FMP request failed (${response.status}) for ${url}: ${body.slice(0, 500)}`);
  }

  return (await response.json()) as T;
};

const requestJsonOrEmptyArray = async (url: string): Promise<JsonRecord[]> => {
  try {
    const payload = await requestJson<unknown>(url);
    return Array.isArray(payload) ? payload.map((row) => asRecord(row)) : [];
  } catch {
    return [];
  }
};

const buildUrl = (path: string, query: Record<string, string>): string => {
  const normalizedPath = path.replace(/^\/+/, '');
  const url = new URL(
    normalizedPath,
    env.fmpBaseUrl.endsWith('/') ? env.fmpBaseUrl : `${env.fmpBaseUrl}/`
  );

  for (const [key, value] of Object.entries(query)) {
    if (value) url.searchParams.set(key, value);
  }

  return url.toString();
};

const parseQuarter = (value: unknown): number | null => {
  if (value == null) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const text = toStringSafe(value).toUpperCase();
  if (/^Q[1-4]$/.test(text)) return Number(text.slice(1));
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
};

const selectStatementForReportDate = (rows: JsonRecord[], reportDate: string): JsonRecord | null => {
  if (rows.length === 0) return null;
  const target = normalizeDate(reportDate);
  if (!target) return rows[0];

  const scored = rows
    .map((row) => {
      const rowDate =
        normalizeDate(row.date) ||
        normalizeDate(row.fillingDate) ||
        normalizeDate(row.acceptedDate);
      return { row, rowDate };
    })
    .filter((item) => item.rowDate);

  const onOrBefore = scored
    .filter((item) => item.rowDate && item.rowDate <= target)
    .sort((left, right) => (right.rowDate ?? '').localeCompare(left.rowDate ?? ''));

  return onOrBefore[0]?.row ?? rows[0];
};

const fetchPreferredStatementRows = async (
  path: string,
  symbol: string,
  apiKey: string
): Promise<{ rows: JsonRecord[]; quarterlyUrl: string; annualUrl: string }> => {
  const quarterlyUrl = buildUrl(path, {
    symbol,
    limit: '8',
    period: 'quarter',
    apikey: apiKey
  });
  const annualUrl = buildUrl(path, {
    symbol,
    limit: '8',
    period: 'annual',
    apikey: apiKey
  });

  const quarterlyRows = await requestJsonOrEmptyArray(quarterlyUrl);
  if (quarterlyRows.length > 0) {
    return { rows: quarterlyRows, quarterlyUrl, annualUrl };
  }

  const annualRows = await requestJsonOrEmptyArray(annualUrl);
  return { rows: annualRows, quarterlyUrl, annualUrl };
};

const selectTranscriptMetaForReportDate = (
  rows: JsonRecord[],
  reportDate: string
): { year: number; quarter: number } | null => {
  if (rows.length === 0) return null;
  const target = normalizeDate(reportDate);

  const normalized = rows
    .map((row) => {
      const year = toNumberOrNull(row.fiscalYear ?? row.year);
      const quarter = parseQuarter(row.quarter ?? row.fiscalQuarter ?? row.period);
      const date = normalizeDate(row.date);
      return { year, quarter, date };
    })
    .filter((item) => item.year != null && item.quarter != null);

  if (normalized.length === 0) return null;

  if (target) {
    const onOrBefore = normalized
      .filter((item) => item.date && item.date <= target)
      .sort((left, right) => {
        if (left.date !== right.date) return (right.date ?? '').localeCompare(left.date ?? '');
        if ((left.year ?? 0) !== (right.year ?? 0)) return (right.year ?? 0) - (left.year ?? 0);
        return (right.quarter ?? 0) - (left.quarter ?? 0);
      });
    if (onOrBefore.length > 0) {
      return {
        year: Number(onOrBefore[0].year),
        quarter: Number(onOrBefore[0].quarter)
      };
    }
  }

  const latest = normalized.sort((left, right) => {
    if ((left.year ?? 0) !== (right.year ?? 0)) return (right.year ?? 0) - (left.year ?? 0);
    return (right.quarter ?? 0) - (left.quarter ?? 0);
  })[0];

  return latest ? { year: Number(latest.year), quarter: Number(latest.quarter) } : null;
};

const quarterFromDate = (date: string): number => {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return Math.floor(new Date().getUTCMonth() / 3) + 1;
  return Math.floor(parsed.getUTCMonth() / 3) + 1;
};

const yearFromDate = (date: string): number => {
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return new Date().getUTCFullYear();
  return parsed.getUTCFullYear();
};

const fetchLatestHolderAnalytics = async (
  symbol: string,
  apiKey: string,
  reportDate: string
): Promise<JsonRecord[] | null> => {
  let year = yearFromDate(reportDate);
  let quarter = quarterFromDate(reportDate);

  for (let index = 0; index < 8; index += 1) {
    const url = buildUrl('/institutional-ownership/extract-analytics/holder', {
      symbol,
      year: String(year),
      quarter: String(quarter),
      page: '0',
      limit: '10',
      apikey: apiKey
    });

    try {
      const rows = await requestJson<unknown>(url);
      if (Array.isArray(rows) && rows.length > 0) {
        return rows.map((row) => asRecord(row));
      }
    } catch {
      // Continue walking backward through quarters.
    }

    quarter -= 1;
    if (quarter === 0) {
      quarter = 4;
      year -= 1;
    }
  }

  return null;
};

export const fetchCompanySnapshot = async (
  ticker: string,
  reportDate: string
): Promise<CompanySnapshot> => {
  const symbol = toUpperTicker(ticker);
  if (!symbol) throw new Error('Missing ticker.');
  if (!env.fmpApiKey) throw new Error('Missing FMP_API_KEY in runtime configuration.');

  const profileUrl = buildUrl('/profile', { symbol, apikey: env.fmpApiKey });
  const transcriptDatesUrl = buildUrl('/earning-call-transcript-dates', {
    symbol,
    apikey: env.fmpApiKey
  });

  const [profileRaw, incomeStatementResult, balanceStatementResult, transcriptDatesRaw] =
    await Promise.all([
    requestJson<unknown>(profileUrl),
    fetchPreferredStatementRows('/income-statement', symbol, env.fmpApiKey),
    fetchPreferredStatementRows('/balance-sheet-statement', symbol, env.fmpApiKey),
    requestJson<unknown>(transcriptDatesUrl).catch(() => [] as unknown[])
    ]);

  const profile = Array.isArray(profileRaw) ? asRecord(profileRaw[0]) : {};
  const incomeRows = incomeStatementResult.rows;
  const balanceRows = balanceStatementResult.rows;
  const transcriptDateRows = Array.isArray(transcriptDatesRaw)
    ? transcriptDatesRaw.map((row) => asRecord(row))
    : [];

  const selectedIncome = selectStatementForReportDate(incomeRows, reportDate);
  const selectedBalance = selectStatementForReportDate(balanceRows, reportDate);
  if (!selectedIncome || !selectedBalance) {
    throw new Error(`FMP fetch failed for ${symbol}: missing normalized financial statements.`);
  }

  let transcriptText: string | null = null;
  const transcriptMeta = selectTranscriptMetaForReportDate(transcriptDateRows, reportDate);
  if (transcriptMeta) {
    const transcriptUrl = buildUrl('/earning-call-transcript', {
      symbol,
      year: String(transcriptMeta.year),
      quarter: String(transcriptMeta.quarter),
      apikey: env.fmpApiKey
    });

    try {
      const transcriptRows = await requestJson<unknown>(transcriptUrl);
      if (Array.isArray(transcriptRows) && transcriptRows.length > 0) {
        const transcript = asRecord(transcriptRows[0]);
        transcriptText =
          toStringSafe(transcript.content) || toStringSafe(transcript.transcript) || null;
      }
    } catch {
      transcriptText = null;
    }
  }

  const holderAnalytics = await fetchLatestHolderAnalytics(symbol, env.fmpApiKey, reportDate);

  return {
    symbol,
    company: toStringSafe(profile.companyName) || null,
    sector: toStringSafe(profile.sector) || null,
    industry: toStringSafe(profile.industry) || null,
    securityType: toStringSafe(holderAnalytics?.[0]?.typeOfSecurity) || null,
    exchange: toStringSafe(profile.exchange) || null,
    country: toStringSafe(profile.country) || null,
    description: toStringSafe(profile.description) || null,
    marketCap: toNumberOrNull(profile.marketCap) ?? toNumberOrNull(profile.mktCap) ?? null,
    totalAssets: toNumberOrNull(selectedBalance.totalAssets),
    totalDebt: toNumberOrNull(selectedBalance.totalDebt),
    cashAndShortTermInvestments:
      toNumberOrNull(selectedBalance.cashAndShortTermInvestments) ??
      toNumberOrNull(selectedBalance.cashAndCashEquivalents) ??
      null,
    longTermInvestments: toNumberOrNull(selectedBalance.longTermInvestments),
    revenue: toNumberOrNull(selectedIncome.revenue),
    interestIncome:
      toNumberOrNull(selectedIncome.interestIncome) ??
      toNumberOrNull(selectedIncome.interestIncomeNonOperating) ??
      null,
    nonOperatingIncomeExcludingInterest:
      toNumberOrNull(selectedIncome.nonOperatingIncomeExcludingInterest) ??
      toNumberOrNull(selectedIncome.otherNonOperatingIncome) ??
      null,
    transcriptText,
    sourceMeta: {
      reportDate,
      requestUrls: {
        profileUrl,
        incomeQuarterlyUrl: incomeStatementResult.quarterlyUrl,
        incomeAnnualUrl: incomeStatementResult.annualUrl,
        balanceQuarterlyUrl: balanceStatementResult.quarterlyUrl,
        balanceAnnualUrl: balanceStatementResult.annualUrl,
        transcriptDatesUrl
      }
    }
  };
};
