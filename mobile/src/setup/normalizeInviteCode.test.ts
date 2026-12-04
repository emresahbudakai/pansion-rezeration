import { normalizeInviteCode } from './normalizeInviteCode';

test.each([
  ['ab3-k9x', 'AB3K9X'],
  [' abc def ', 'ABCDEF'],
  ['iiii', 'IIII'],
])('normalizeInviteCode(%j) -> %j', (raw, expected) => {
  expect(normalizeInviteCode(raw)).toBe(expected);
});

test('always upper-cases with the en locale, never tr', () => {
  const spy = jest.spyOn(String.prototype, 'toLocaleUpperCase');
  expect(normalizeInviteCode('iiii')).toBe('IIII');
  expect(spy).toHaveBeenCalledWith('en');
  spy.mockRestore();
  expect('iiii'.toLocaleUpperCase('tr')).not.toBe('IIII'); // what a tr locale would have produced
});
