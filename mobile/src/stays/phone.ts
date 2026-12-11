import { AsYouType, getExampleNumber, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';
import examples from 'libphonenumber-js/mobile/examples';

export const callUrl = (e164: string): string => `tel:${e164}`;

export const whatsAppUrl = (e164: string): string => `https://wa.me/${e164.replace(/\D/g, '')}`;

/** A stored number as it is read in the country: '0532 123 45 67' at home, '+49 …' for a foreign one. */
export function phoneText(e164: string, countryCode: string | undefined): string {
  const parsed = parsePhoneNumberFromString(e164);
  if (!parsed) return e164;
  return parsed.country === countryCode ? parsed.formatNational() : parsed.formatInternational();
}

export type PhoneProblem = 'tooShort' | 'invalid';

/** Digits of a full national (mobile) number in the country, e.g. 10 for TR. */
function nationalLength(country: CountryCode): number | undefined {
  return getExampleNumber(country, examples)?.nationalNumber.length;
}

/**
 * What is wrong with a typed phone, or null. Empty is fine (the phone is optional). Fewer digits than a full
 * national number is `tooShort` (still being typed); a full-length number that cannot exist is `invalid`.
 */
export function phoneProblem(text: string, countryCode: string): PhoneProblem | null {
  if (text.trim() === '') return null;
  const country = countryCode as CountryCode;
  if (parsePhoneNumberFromString(text, country)?.isValid()) return null;
  const typer = new AsYouType(country);
  typer.input(text);
  const full = nationalLength(typer.getCountry() ?? country);
  return full !== undefined && typer.getNationalNumber().length < full ? 'tooShort' : 'invalid';
}

/** Groups the digits as the country writes them while typing: '05321234567' -> '0532 123 45 67'. */
export function formatPhoneInput(text: string, countryCode: string): string {
  return new AsYouType(countryCode as CountryCode).input(text);
}

/** Longest digit count the typed number may have: 0-prefixed 11, +90/90 12, other + prefix 15, else 10. */
function maxDigits(text: string): number {
  const digits = text.replace(/\D/g, '');
  if (text.trim().startsWith('+')) return digits.startsWith('90') ? 12 : 15;
  if (digits.startsWith('0')) return 11;
  if (digits.startsWith('90')) return 12;
  return 10;
}

/** Cuts the text after the maximum digit count; separators after the cut are dropped too. */
export function limitPhoneDigits(text: string): string {
  const max = maxDigits(text);
  let count = 0;
  let out = '';
  for (const ch of text) {
    if (/\d/.test(ch)) {
      if (count === max) return out.replace(/\D+$/, '');
      count++;
    }
    out += ch;
  }
  return out;
}
