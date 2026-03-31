import { describe, expect, it } from 'vitest';
import { POST } from '@/app/api/screen/route';

describe('POST /api/screen', () => {
  it('validates request payload and returns structured error details', async () => {
    const response = await POST(
      new Request('http://localhost/api/screen', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ticker: '', reportDate: 'bad-date' })
      })
    );

    expect(response.status).toBe(400);

    const payload = await response.json();
    expect(payload.error).toBe('invalid_request');
    expect(payload.details).toBeDefined();
  });
});
