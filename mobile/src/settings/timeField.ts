export function isValidTime(s: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

/** Normalizes typed input to HH:mm: `8` → `08:00`, `8:30` → `08:30`; null when it is not a time. */
export function toHHmm(s: string): string | null {
  const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(s.trim());
  if (!m) return null;
  const out = `${m[1].padStart(2, '0')}:${m[2] ?? '00'}`;
  return isValidTime(out) ? out : null;
}
