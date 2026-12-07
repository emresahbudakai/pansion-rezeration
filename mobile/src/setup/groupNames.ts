export const GROUP_PRESETS: string[] = [
  'Zemin Kat',
  '1. Kat',
  '2. Kat',
  '3. Kat',
  '4. Kat',
  '5. Kat',
  'Blok A',
  'Blok B',
  'Bahçe',
];

const LOCALE = 'tr-TR';
const FLOOR = /^(\d+)\s*\.?\s*kat$/;
// ASCII "I" lowercases to "ı" in tr-TR, so "ZEMIN" must match too.
const GROUND = /^zem[iı]n( kat)?$/;

/** "2.KAT" → "2. Kat", "zemin" → "Zemin Kat", "bahçe evi" → "Bahçe Evi" (Turkish casing). */
export function normalizeGroupName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, ' ');
  const lower = name.toLocaleLowerCase(LOCALE);
  const floor = FLOOR.exec(lower);
  if (floor) return `${String(Number(floor[1]))}. Kat`;
  if (GROUND.test(lower)) return 'Zemin Kat';
  return name
    .split(' ')
    .map((w) => w.charAt(0).toLocaleUpperCase(LOCALE) + w.slice(1).toLocaleLowerCase(LOCALE))
    .join(' ');
}

const key = (name: string) => normalizeGroupName(name).toLocaleLowerCase(LOCALE);

/** True when `name` reads the same as one of `existing` after normalizing (blank names never clash). */
export function groupNameTaken(name: string, existing: string[]): boolean {
  const k = key(name);
  return k !== '' && existing.some((e) => key(e) === k);
}

/** The presets not used yet as a group name. */
export function availablePresets(existing: string[]): string[] {
  return GROUP_PRESETS.filter((p) => !groupNameTaken(p, existing));
}
