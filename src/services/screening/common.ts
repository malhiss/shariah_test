export const toStringSafe = (value: unknown): string => {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
};

export const toNumberOrNull = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

export const toUpperTicker = (value: string): string => value.trim().toUpperCase();

export const normalizeDate = (value: unknown): string | null => {
  const text = toStringSafe(value);
  if (!text) return null;

  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
};

export const resolveReportDate = (value?: string | null, now: Date = new Date()): string => {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return now.toISOString().slice(0, 10);
  const normalized = normalizeDate(text);
  if (normalized) return normalized;
  throw new Error('Invalid report date.');
};

export const normalizeLabel = (value: string | null | undefined): string | null => {
  if (!value) return null;
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
};
