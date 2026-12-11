// Days are 'YYYY-MM-DD' strings. Nothing here depends on the device time zone:
// day arithmetic runs in UTC, and "today" / wall-clock times use Intl with an explicit timeZone.

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

function parseDay(day: string): [number, number, number] {
  const m = DAY_RE.exec(day);
  if (!m) throw new RangeError(`Invalid day: ${day}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function dayToUtcMs(day: string): number {
  const [y, mo, d] = parseDay(day);
  return Date.UTC(y, mo - 1, d);
}

function utcMsToDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

type Wall = { y: number; mo: number; d: number; h: number; mi: number; s: number };

function wallClock(instant: Date, timeZone: string): Wall {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { y: get('year'), mo: get('month'), d: get('day'), h: get('hour'), mi: get('minute'), s: get('second') };
}

/** Offset (ms) of the zone from UTC at the given instant. */
function zoneOffsetMs(instant: Date, timeZone: string): number {
  const w = wallClock(instant, timeZone);
  const asUtc = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** The calendar day it is right now in the given time zone. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  const w = wallClock(now, timeZone);
  return utcMsToDay(Date.UTC(w.y, w.mo - 1, w.d));
}

export function addDays(day: string, n: number): string {
  return utcMsToDay(dayToUtcMs(day) + n * MS_PER_DAY);
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.round((dayToUtcMs(checkOut) - dayToUtcMs(checkIn)) / MS_PER_DAY);
}

export function daysFrom(start: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}

function utcNoon(day: string): Date {
  return new Date(dayToUtcMs(day) + 12 * 3_600_000);
}

const dayFormat = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'short', weekday: 'short' });
const dayMonthLong = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'long' });
const dayOnly = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric' });
const dayMonthShort = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'short' });

/** '2026-12-05' -> '5 Ara Cum' */
export function formatDay(day: string): string {
  return dayFormat.format(utcNoon(day));
}

/** An instant as the phone's calendar day: '9 Ocak 2027 Cumartesi' */
export function formatFullDate(iso: string): string {
  return new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' }).format(new Date(iso));
}

const weekdayShort = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', weekday: 'short' });
const weekdayLong = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', weekday: 'long' });
const monthLong = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', month: 'long' });
const monthYear = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', month: 'long', year: 'numeric' });

/** '2026-12-09' -> 'Çar' (grid header, top line) */
export function formatWeekday(day: string): string {
  return weekdayShort.format(utcNoon(day));
}

/** '2026-12-09' -> 'Çarşamba' */
export function formatWeekdayLong(day: string): string {
  return weekdayLong.format(utcNoon(day));
}

/** '2026-12-09' -> '9' (grid header, bottom line) */
export function formatDayNumber(day: string): string {
  return dayOnly.format(utcNoon(day));
}

/** The month(s) a window covers: 'Aralık 2026', 'Kasım – Aralık 2026', 'Aralık 2026 – Ocak 2027'. */
export function formatMonths(from: string, to: string): string {
  const [y1, m1] = parseDay(from);
  const [y2, m2] = parseDay(to);
  if (y1 === y2 && m1 === m2) return monthYear.format(utcNoon(from));
  if (y1 === y2) return `${monthLong.format(utcNoon(from))} – ${monthYear.format(utcNoon(to))}`;
  return `${monthYear.format(utcNoon(from))} – ${monthYear.format(utcNoon(to))}`;
}

/** '6 Ara' */
export function formatDayMonth(day: string, style: 'short' | 'long' = 'short'): string {
  return (style === 'long' ? dayMonthLong : dayMonthShort).format(utcNoon(day));
}

/** '15 Ara Sal' */
export function formatDayMonthWeekday(day: string): string {
  return `${formatDayMonth(day)} ${formatWeekday(day)}`;
}

// Turkish locative suffix by month (vowel harmony + consonant assimilation): "6 Aralık'ta", "6 Kasım'da".
const LOCATIVE = ['ta', 'ta', 'ta', 'da', 'ta', 'da', 'da', 'ta', 'de', 'de', 'da', 'ta'];

/** '2026-12-06' -> "6 Aralık'ta" */
export function formatDayLocative(day: string): string {
  const [, mo] = parseDay(day);
  return `${dayMonthLong.format(utcNoon(day))}'${LOCATIVE[mo - 1]}`;
}

/** '5–8 Aralık'; across months '30 Kasım – 2 Aralık'. */
export function formatRange(checkIn: string, checkOut: string): string {
  const [, m1] = parseDay(checkIn);
  const [, m2] = parseDay(checkOut);
  if (m1 === m2) {
    return `${dayOnly.format(utcNoon(checkIn))}–${dayMonthLong.format(utcNoon(checkOut))}`;
  }
  return `${dayMonthLong.format(utcNoon(checkIn))} – ${dayMonthLong.format(utcNoon(checkOut))}`;
}

/** Wall-clock day + 'HH:mm' in the zone -> UTC ISO string. Handles DST. */
export function zonedDateTimeToIso(day: string, time: string, timeZone: string): string {
  const [y, mo, d] = parseDay(day);
  const [h, mi] = time.split(':').map(Number);
  const wallAsUtc = Date.UTC(y, mo - 1, d, h, mi);
  let instant = wallAsUtc - zoneOffsetMs(new Date(wallAsUtc), timeZone);
  // The offset may differ at the corrected instant (DST edge); settle once more.
  instant = wallAsUtc - zoneOffsetMs(new Date(instant), timeZone);
  return new Date(instant).toISOString();
}

const MIN_OPTION_LEAD_MS = 2 * 3_600_000;
const QUARTER_MS = 15 * 60_000;
const MINUTE_MS = 60_000;

/**
 * Default end of an option, as UTC ISO, in the pension's zone: the earlier of tomorrow 18:00 and the arrival day
 * 12:00. An end less than two hours away is no use, so then today 18:00, and failing that two hours from now
 * rounded up to the next quarter hour.
 */
export function defaultOptionExpiry(timeZone: string, checkIn: string, now: Date = new Date()): string {
  const today = todayIn(timeZone, now);
  const earliest = now.getTime() + MIN_OPTION_LEAD_MS;
  const tomorrowEvening = zonedDateTimeToIso(addDays(today, 1), '18:00', timeZone);
  const arrivalNoon = zonedDateTimeToIso(checkIn, '12:00', timeZone);
  const candidates = [
    Date.parse(tomorrowEvening) < Date.parse(arrivalNoon) ? tomorrowEvening : arrivalNoon,
    zonedDateTimeToIso(today, '18:00', timeZone),
  ];
  const fit = candidates.find((iso) => Date.parse(iso) > earliest);
  if (fit) return fit;
  const wholeMinute = Math.floor(earliest / MINUTE_MS) * MINUTE_MS;
  return new Date(Math.ceil(wholeMinute / QUARTER_MS) * QUARTER_MS).toISOString();
}

/** The option ends on a later local day than the guest arrives. */
export function optionEndsAfterArrival(optionIso: string, checkIn: string, timeZone: string): boolean {
  return dayIn(optionIso, timeZone) > checkIn;
}

/** 'HH:mm' of an instant in the zone. */
export function timeIn(iso: string, timeZone: string): string {
  const w = wallClock(new Date(iso), timeZone);
  return `${String(w.h).padStart(2, '0')}:${String(w.mi).padStart(2, '0')}`;
}

/** Calendar day of an instant in the zone. */
export function dayIn(iso: string, timeZone: string): string {
  return todayIn(timeZone, new Date(iso));
}
