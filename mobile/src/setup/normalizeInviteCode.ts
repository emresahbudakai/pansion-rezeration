/** Strips spaces and dashes and upper-cases with the English locale, so Turkish `i` never becomes `İ`. */
export function normalizeInviteCode(raw: string): string {
  return raw.replace(/[\s-]/g, '').toLocaleUpperCase('en');
}
