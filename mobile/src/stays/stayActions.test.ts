import { bookingScopeFits, stayActions } from './stayActions';

const now = new Date('2026-12-05T10:00:00Z');
const today = '2026-12-05';
const ctx = { today, now, canEdit: true };

test('confirmed today offers check-in, payment, extend, edit, cancel, share', () => {
  expect(stayActions({ status: 'CONFIRMED', checkIn: today }, ctx)).toEqual(['checkIn', 'payment', 'extend', 'edit', 'cancel', 'share']);
  // Arrival still ahead: no check-in yet.
  expect(stayActions({ status: 'CONFIRMED', checkIn: '2026-12-06' }, ctx)).toEqual(['payment', 'extend', 'edit', 'cancel', 'share']);
});

test('option offers confirm, extend option, release', () => {
  const option = { status: 'OPTION' as const, checkIn: '2026-12-09', optionExpiresAt: '2026-12-06T15:00:00Z' };
  expect(stayActions(option, ctx)).toEqual([
    'payment',
    'extend',
    'edit',
    'confirmOption',
    'extendOption',
    'releaseOption',
    'cancel',
    'share',
  ]);
  // An expired option offers the same choices (spec 5.4: Kesinleştir, Süreyi uzat, Boşalt).
  expect(stayActions({ ...option, optionExpiresAt: '2026-12-05T09:00:00Z' }, ctx)).toContain('releaseOption');
});

test('option that has begun also offers check-in', () => {
  const started = { status: 'OPTION' as const, checkIn: today, optionExpiresAt: '2026-12-06T15:00:00Z' };
  expect(stayActions(started, ctx)[0]).toBe('checkIn');
});

test('overdue offers no-show', () => {
  expect(stayActions({ status: 'CONFIRMED', checkIn: '2026-12-04' }, ctx)).toEqual([
    'checkIn',
    'payment',
    'extend',
    'edit',
    'noShow',
    'cancel',
    'share',
  ]);
});

test('checked in and checked out', () => {
  expect(stayActions({ status: 'CHECKED_IN', checkIn: '2026-12-03' }, ctx)).toEqual(['payment', 'extend', 'edit', 'undoCheckIn', 'cancel', 'share']);
  expect(stayActions({ status: 'CHECKED_OUT', checkIn: '2026-12-01' }, ctx)).toEqual(['payment', 'cancel', 'share']);
});

test('cancelled offers only share', () => {
  expect(stayActions({ status: 'CANCELLED', checkIn: today }, ctx)).toEqual(['share']);
});

test('viewer gets only share', () => {
  const viewer = { ...ctx, canEdit: false };
  expect(stayActions({ status: 'CONFIRMED', checkIn: '2026-12-04' }, viewer)).toEqual(['share']);
  expect(stayActions({ status: 'OPTION', checkIn: '2026-12-09' }, viewer)).toEqual(['share']);
});

test('booking scope only when every other live room fits the reason', () => {
  const s = (status: 'OPTION' | 'CONFIRMED' | 'CHECKED_IN' | 'CANCELLED') => ({ status });
  expect(bookingScopeFits('CANCELLED', [])).toBe(false);
  expect(bookingScopeFits('CANCELLED', [s('CANCELLED')])).toBe(false);
  expect(bookingScopeFits('CANCELLED', [s('CHECKED_IN'), s('CANCELLED')])).toBe(true);
  expect(bookingScopeFits('NO_SHOW', [s('CONFIRMED'), s('CANCELLED')])).toBe(true);
  expect(bookingScopeFits('NO_SHOW', [s('CONFIRMED'), s('CHECKED_IN')])).toBe(false);
  expect(bookingScopeFits('OPTION_RELEASED', [s('OPTION')])).toBe(true);
  expect(bookingScopeFits('OPTION_RELEASED', [s('CONFIRMED')])).toBe(false);
});
