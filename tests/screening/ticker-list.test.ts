import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TICKER_LIST_PATH,
  parseTickerListFile
} from '@/src/services/screening/ticker-list';

describe('parseTickerListFile', () => {
  it('parses the temporary ticker json format', () => {
    const parsed = parseTickerListFile({
      reportDate: '2024-12-31',
      tickers: ['AAPL', 'MSFT', 'HLAL']
    });

    expect(parsed.reportDate).toBe('2024-12-31');
    expect(parsed.tickers).toEqual(['AAPL', 'MSFT', 'HLAL']);
  });

  it('defaults reportDate when omitted', () => {
    const parsed = parseTickerListFile(
      {
        tickers: ['AAPL', 'MSFT']
      },
      new Date('2026-03-24T10:00:00.000Z')
    );

    expect(parsed.reportDate).toBe('2026-03-24');
    expect(parsed.tickers).toEqual(['AAPL', 'MSFT']);
  });

  it('exposes the default ticker list path', () => {
    expect(DEFAULT_TICKER_LIST_PATH.replace(/\\/g, '/').endsWith('data/screening-tickers.json')).toBe(
      true
    );
  });
});
