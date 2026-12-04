import { isVersionSupported } from './version';

test.each([
  ['1.0.0', '1.0.0', true],
  ['1.10.0', '1.9.0', true],
  ['1.9.0', '1.10.0', false],
  ['1.0', '1.0.1', false],
  ['2.0.0', '1.99.99', true],
])('isVersionSupported(%s, %s) = %s', (current, min, expected) => {
  expect(isVersionSupported(current, min)).toBe(expected);
});
