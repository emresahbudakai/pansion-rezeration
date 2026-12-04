import { COUNTRIES, defaultTimezone } from './countries';

test('TR defaults to Europe/Istanbul', () => {
  expect(COUNTRIES[0].code).toBe('TR');
  expect(defaultTimezone('TR', 'America/Chicago')).toBe('Europe/Istanbul');
});

test('US uses device timezone when it is a US zone', () => {
  expect(defaultTimezone('US', 'America/Chicago')).toBe('America/Chicago');
});

test('US falls back to first zone for foreign device tz', () => {
  const us = COUNTRIES.find((c) => c.code === 'US')!;
  expect(defaultTimezone('US', 'Europe/Istanbul')).toBe(us.timezones[0]);
});
