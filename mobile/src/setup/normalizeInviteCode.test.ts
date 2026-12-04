import { normalizeInviteCode } from './normalizeInviteCode';

test.each([
  ['ab3-k9x', 'AB3K9X'],
  [' abc def ', 'ABCDEF'],
  ['iiii', 'IIII'],
])('normalizeInviteCode(%j) -> %j', (raw, expected) => {
  expect(normalizeInviteCode(raw)).toBe(expected);
});
