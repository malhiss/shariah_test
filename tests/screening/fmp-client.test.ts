import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '@/src/config/env';
import { fetchCompanySnapshot } from '@/src/services/screening/fmp-client';

describe('fetchCompanySnapshot', () => {
  const originalFetch = global.fetch;
  const originalApiKey = env.fmpApiKey;
  const originalBaseUrl = env.fmpBaseUrl;

  afterEach(() => {
    global.fetch = originalFetch;
    env.fmpApiKey = originalApiKey;
    env.fmpBaseUrl = originalBaseUrl;
    vi.restoreAllMocks();
  });

  it('prefers quarterly financial statements for latest screening', async () => {
    env.fmpApiKey = 'test-key';
    env.fmpBaseUrl = 'https://financialmodelingprep.com/stable';

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes('/profile')) {
        return new Response(
          JSON.stringify([
            {
              symbol: 'AAPL',
              companyName: 'Apple Inc.',
              sector: 'Technology',
              industry: 'Consumer Electronics',
              marketCap: 1000000
            }
          ]),
          { status: 200 }
        );
      }

      if (url.includes('/income-statement') && url.includes('period=quarter')) {
        return new Response(
          JSON.stringify([
            {
              date: '2025-12-27',
              revenue: 2000,
              interestIncome: 10,
              nonOperatingIncomeExcludingInterest: 0
            }
          ]),
          { status: 200 }
        );
      }

      if (url.includes('/balance-sheet-statement') && url.includes('period=quarter')) {
        return new Response(
          JSON.stringify([
            {
              date: '2025-12-27',
              totalAssets: 5000,
              totalDebt: 1000,
              cashAndShortTermInvestments: 800,
              longTermInvestments: 100
            }
          ]),
          { status: 200 }
        );
      }

      if (url.includes('/income-statement') || url.includes('/balance-sheet-statement')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }

      if (url.includes('/earning-call-transcript-dates')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }

      if (url.includes('/institutional-ownership/extract-analytics/holder')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }

      return new Response(JSON.stringify([]), { status: 200 });
    });

    global.fetch = fetchMock as typeof global.fetch;

    const snapshot = await fetchCompanySnapshot('AAPL', '2026-03-24');

    expect(snapshot.revenue).toBe(2000);
    expect(snapshot.totalAssets).toBe(5000);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/income-statement?symbol=AAPL&limit=8&period=quarter&apikey=test-key'),
      expect.any(Object)
    );
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(
        '/balance-sheet-statement?symbol=AAPL&limit=8&period=quarter&apikey=test-key'
      ),
      expect.any(Object)
    );
  });
});
