import { resolveReportDate } from '@/src/services/screening/common';
import { z } from 'zod';
import { normalizeDate } from '@/src/services/screening/common';
import { screenTicker } from '@/src/services/screening';

const requestSchema = z.object({
  ticker: z.string().trim().min(1, 'Ticker is required.'),
  reportDate: z
    .string()
    .trim()
    .refine((value) => !value || normalizeDate(value) !== null, 'Report date must be a valid date.')
    .optional()
});

export async function POST(request: Request): Promise<Response> {
  try {
    const json = await request.json();
    const parsed = requestSchema.safeParse(json);

    if (!parsed.success) {
      return Response.json(
        {
          error: 'invalid_request',
          details: parsed.error.flatten()
        },
        { status: 400 }
      );
    }

    const result = await screenTicker(parsed.data.ticker, resolveReportDate(parsed.data.reportDate));
    return Response.json(result, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown screening error.';
    return Response.json(
      {
        error: 'screening_failed',
        message
      },
      { status: 500 }
    );
  }
}
