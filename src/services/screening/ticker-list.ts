import path from 'node:path';
import { z } from 'zod';
import { resolveReportDate } from '@/src/services/screening/common';

const tickerListSchema = z.object({
  reportDate: z.string().trim().min(1).optional(),
  tickers: z.array(z.string().trim().min(1)).min(1)
});

export const DEFAULT_TICKER_LIST_PATH = path.join(process.cwd(), 'data', 'screening-tickers.json');

export type TickerListFile = z.infer<typeof tickerListSchema>;

export const parseTickerListFile = (
  value: unknown,
  now: Date = new Date()
): { reportDate: string; tickers: string[] } => {
  const parsed = tickerListSchema.parse(value);
  return {
    reportDate: resolveReportDate(parsed.reportDate, now),
    tickers: parsed.tickers
  };
};
