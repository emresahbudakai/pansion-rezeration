import { dark, light } from '@/theme/colors';

import { kindStyle, stayKind, type StayKind } from './visual';

const now = new Date('2026-12-05T10:00:00Z');
const today = '2026-12-05';

test('overdue when confirmed and arrival before today', () => {
  expect(stayKind({ status: 'CONFIRMED', checkIn: '2026-12-04' }, today, now)).toBe('overdue');
  expect(stayKind({ status: 'CONFIRMED', checkIn: '2026-12-05' }, today, now)).toBe('confirmed');
  expect(stayKind({ status: 'CONFIRMED', checkIn: '2026-12-09' }, today, now)).toBe('confirmed');
});

test('optionExpired when option and expiry passed', () => {
  expect(stayKind({ status: 'OPTION', checkIn: '2026-12-09', optionExpiresAt: '2026-12-05T09:00:00Z' }, today, now)).toBe('optionExpired');
  expect(stayKind({ status: 'OPTION', checkIn: '2026-12-09', optionExpiresAt: '2026-12-05T18:00:00Z' }, today, now)).toBe('option');
  expect(stayKind({ status: 'OPTION', checkIn: '2026-12-09', optionExpiresAt: null }, today, now)).toBe('option');
});

test('checkedIn and checkedOut map directly', () => {
  // arrival in the past must not turn them orange
  expect(stayKind({ status: 'CHECKED_IN', checkIn: '2026-12-01' }, today, now)).toBe('checkedIn');
  expect(stayKind({ status: 'CHECKED_OUT', checkIn: '2026-12-01' }, today, now)).toBe('checkedOut');
  expect(stayKind({ status: 'CANCELLED', checkIn: '2026-12-01' }, today, now)).toBe('cancelled');
});

test('every kind has an icon or a distinct pattern', () => {
  const kinds: StayKind[] = ['option', 'optionExpired', 'confirmed', 'overdue', 'checkedIn', 'checkedOut', 'cancelled'];
  for (const palette of [light, dark]) {
    for (const kind of kinds) {
      const s = kindStyle(kind, palette);
      expect(s.icon !== null || s.dashed || s.tentative).toBe(true);
    }
    const tuples = kinds.map((k) => {
      const s = kindStyle(k, palette);
      return JSON.stringify([s.icon, s.dashed, s.tentative, s.color]);
    });
    expect(new Set(tuples).size).toBe(kinds.length);
  }
});

test('optionExpired is tentative (dashed on the calendar) with the attention colour', () => {
  const s = kindStyle('optionExpired', light);
  expect(s.tentative).toBe(true);
  expect(s.color).toBe(light.status.attention.color);
});
