import {
  addDays,
  dayIn,
  daysFrom,
  defaultOptionExpiry,
  formatDay,
  formatRange,
  nightsBetween,
  timeIn,
  todayIn,
  zonedDateTimeToIso,
} from './dates';

test('todayIn uses the pension zone, not the device', () => {
  const now = new Date('2026-12-05T22:30:00Z');
  expect(todayIn('Europe/Istanbul', now)).toBe('2026-12-06');
  expect(todayIn('UTC', now)).toBe('2026-12-05');
});

test('addDays crosses month and year', () => {
  expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
});

test('nightsBetween', () => {
  expect(nightsBetween('2026-12-05', '2026-12-08')).toBe(3);
  expect(nightsBetween('2026-12-30', '2027-01-02')).toBe(3);
});

test('daysFrom lists consecutive days', () => {
  expect(daysFrom('2026-12-30', 3)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
});

test('defaultOptionExpiry is tomorrow 18:00 pension time', () => {
  expect(defaultOptionExpiry('Europe/Istanbul', new Date('2026-12-05T10:00:00Z'))).toBe('2026-12-06T15:00:00.000Z');
  // 22:30Z is already the 6th in Istanbul, so "tomorrow" is the 7th
  expect(defaultOptionExpiry('Europe/Istanbul', new Date('2026-12-05T22:30:00Z'))).toBe('2026-12-07T15:00:00.000Z');
});

test('zonedDateTimeToIso handles DST zones', () => {
  expect(zonedDateTimeToIso('2026-12-06', '18:00', 'Europe/Istanbul')).toBe('2026-12-06T15:00:00.000Z');
  expect(zonedDateTimeToIso('2026-07-15', '18:00', 'Europe/Berlin')).toBe('2026-07-15T16:00:00.000Z'); // UTC+2
  expect(zonedDateTimeToIso('2026-12-15', '18:00', 'Europe/Berlin')).toBe('2026-12-15T17:00:00.000Z'); // UTC+1
  expect(zonedDateTimeToIso('2026-12-15', '18:00', 'UTC')).toBe('2026-12-15T18:00:00.000Z');
});

test('timeIn and dayIn read an instant in the zone', () => {
  expect(timeIn('2026-12-06T15:00:00.000Z', 'Europe/Istanbul')).toBe('18:00');
  expect(dayIn('2026-12-05T22:30:00.000Z', 'Europe/Istanbul')).toBe('2026-12-06');
});

test('formatDay gives day, short month, short weekday', () => {
  // 2026-12-04 is a Friday, 2026-12-05 a Saturday (the brief's '5 Ara Cum' example is only a format sample)
  expect(formatDay('2026-12-04')).toBe('4 Ara Cum');
  expect(formatDay('2026-12-05')).toBe('5 Ara Cmt');
});

test('formatRange same month and across months', () => {
  expect(formatRange('2026-12-05', '2026-12-08')).toBe('5–8 Aralık');
  expect(formatRange('2026-11-30', '2026-12-02')).toBe('30 Kasım – 2 Aralık');
});
