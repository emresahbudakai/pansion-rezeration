import { callUrl, whatsAppUrl } from './phone';

test('whatsapp url drops plus sign', () => {
  expect(whatsAppUrl('+905321234567')).toBe('https://wa.me/905321234567');
});

test('call url keeps the E.164 number', () => {
  expect(callUrl('+905321234567')).toBe('tel:+905321234567');
});
