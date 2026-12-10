import {
  formatFullDate,
  addDays,
  dayIn,
  daysFrom,
  defaultOptionExpiry,
  formatDay,
  formatDayNumber,
  formatMonths,
  formatRange,
  formatWeekday,
  nightsBetween,
  optionEndsAfterArrival,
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

describe('defaultOptionExpiry (Europe/Istanbul, UTC+3)', () => {
  const TZ = 'Europe/Istanbul';
  const local = (day: string, time: string) => zonedDateTimeToIso(day, time, TZ);
  const tenLocal = new Date('2026-12-07T07:00:00Z'); // 7 Dec 10:00 local

  test('arrival after tomorrow: tomorrow 18:00', () => {
    expect(defaultOptionExpiry(TZ, '2026-12-10', tenLocal)).toBe(local('2026-12-08', '18:00'));
  });

  test('arrival tomorrow: noon of the arrival day comes first', () => {
    expect(defaultOptionExpiry(TZ, '2026-12-08', tenLocal)).toBe(local('2026-12-08', '12:00'));
  });

  test('arrival today in the morning: today 18:00', () => {
    expect(defaultOptionExpiry(TZ, '2026-12-07', tenLocal)).toBe(local('2026-12-07', '18:00'));
  });

  test('arrival today in the evening: two hours from now, up to the next quarter', () => {
    expect(defaultOptionExpiry(TZ, '2026-12-07', new Date('2026-12-07T16:10:00Z'))).toBe(local('2026-12-07', '21:15'));
    // An exact quarter stays.
    expect(defaultOptionExpiry(TZ, '2026-12-07', new Date('2026-12-07T16:15:00Z'))).toBe(local('2026-12-07', '21:15'));
  });

  test('arrival today at 17:00: today 18:00 is too close, so two hours from now', () => {
    // 14:00Z is 17:00 local; 18:00 is not more than two hours away.
    expect(defaultOptionExpiry(TZ, '2026-12-07', new Date('2026-12-07T14:00:00Z'))).toBe(local('2026-12-07', '19:00'));
  });

  test("just after local midnight: noon of today's arrival", () => {
    // 21:30Z is already 8 Dec 00:30 in Istanbul.
    expect(defaultOptionExpiry(TZ, '2026-12-08', new Date('2026-12-07T21:30:00Z'))).toBe(local('2026-12-08', '12:00'));
  });
});

test('optionEndsAfterArrival compares the local day of the expiry', () => {
  const TZ = 'Europe/Istanbul';
  expect(optionEndsAfterArrival(zonedDateTimeToIso('2026-12-09', '10:00', TZ), '2026-12-08', TZ)).toBe(true);
  expect(optionEndsAfterArrival(zonedDateTimeToIso('2026-12-08', '23:00', TZ), '2026-12-08', TZ)).toBe(false);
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

test('grid header parts: short weekday and day number', () => {
  expect(formatWeekday('2026-12-09')).toBe('Çar');
  expect(formatDayNumber('2026-12-09')).toBe('9');
});

test('formatMonths names the month(s) of a window', () => {
  expect(formatMonths('2026-12-01', '2026-12-30')).toBe('Aralık 2026');
  expect(formatMonths('2026-11-20', '2026-12-19')).toBe('Kasım – Aralık 2026');
  expect(formatMonths('2026-12-20', '2027-01-18')).toBe('Aralık 2026 – Ocak 2027');
});

test('formatRange same month and across months', () => {
  expect(formatRange('2026-12-05', '2026-12-08')).toBe('5–8 Aralık');
  expect(formatRange('2026-11-30', '2026-12-02')).toBe('30 Kasım – 2 Aralık');
});

test('formatFullDate spells the whole date out', () => {
  expect(formatFullDate('2027-01-09T12:00:00Z')).toBe('9 Ocak 2027 Cumartesi');
});
