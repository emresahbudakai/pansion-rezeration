import { isValidTime, toHHmm } from './timeField';

test.each([
  ['8', '08:00'],
  ['08:30', '08:30'],
  ['8:30', '08:30'],
  ['21:00', '21:00'],
  [' 7 ', '07:00'],
  ['24:00', null],
  ['8:5', null],
  ['ab', null],
  ['', null],
])('toHHmm(%j)', (input, expected) => {
  expect(toHHmm(input)).toBe(expected);
});

test('isValidTime accepts only HH:mm', () => {
  expect(isValidTime('08:30')).toBe(true);
  expect(isValidTime('23:59')).toBe(true);
  expect(isValidTime('8:30')).toBe(false);
  expect(isValidTime('24:00')).toBe(false);
});
