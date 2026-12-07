import { callUrl, formatPhoneInput, phoneProblem, whatsAppUrl } from './phone';

test('whatsapp url drops plus sign', () => {
  expect(whatsAppUrl('+905321234567')).toBe('https://wa.me/905321234567');
});

test('call url keeps the E.164 number', () => {
  expect(callUrl('+905321234567')).toBe('tel:+905321234567');
});

test('phoneProblem tells a short number from a wrong one', () => {
  expect(phoneProblem('0532 123 45', 'TR')).toBe('tooShort');
  expect(phoneProblem('0532 123 45 67', 'TR')).toBeNull();
  expect(phoneProblem('1234567890', 'TR')).toBe('invalid');
  expect(phoneProblem('+90 532 123 45 67', 'TR')).toBeNull();
  expect(phoneProblem('0212 123 45 67', 'TR')).toBeNull(); // landlines are fine too
});

test('an empty phone is no problem (the field is optional)', () => {
  expect(phoneProblem('', 'TR')).toBeNull();
  expect(phoneProblem('   ', 'TR')).toBeNull();
});

test('formatPhoneInput groups the digits as typed', () => {
  expect(formatPhoneInput('05321234567', 'TR')).toBe('0532 123 45 67');
  expect(formatPhoneInput('0532 12', 'TR')).toBe('0532 12');
  // A deleted digit right after a space does not leave the space behind.
  expect(formatPhoneInput('0532 ', 'TR')).toBe('0532');
});
