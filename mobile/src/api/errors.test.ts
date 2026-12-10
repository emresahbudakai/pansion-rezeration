import i18n from '../i18n';
import tr from '../i18n/tr.json';
import { ApiError, errorMessage } from './errors';

const t = i18n.t.bind(i18n);

const httpError = (code: string, extra: object = {}) =>
  new ApiError({ kind: 'http', status: 409, code, problem: { code, ...extra } });

// Backend'deki tum hata kodlari (ApiException, ApiErrors, Problem*Handler, StayConflicts).
const BACKEND_CODES = [
  'ACCOUNT_PENDING_DELETION',
  'ALREADY_MEMBER',
  'BEDS_BELOW_GUEST_COUNT',
  'CANNOT_CHANGE_OWNER',
  'CANNOT_REMOVE_OWNER',
  'CONCURRENT_UPDATE',
  'CONFLICT',
  'DUPLICATE_ROOM',
  'FORBIDDEN',
  'GUEST_PRESENT_REQUIRED',
  'ID_TOKEN_INVALID',
  'IDENTITY_PROVIDER_UNAVAILABLE',
  'INSUFFICIENT_ROLE',
  'INTERNAL_ERROR',
  'INVALID_DATES',
  'INVALID_PHONE',
  'INVALID_PUSH_TOKEN',
  'INVALID_RANGE',
  'INVALID_ROLE',
  'INVALID_TIMEZONE',
  'INVALID_TRANSITION',
  'INVALID_URL',
  'INVITE_INVALID',
  'INVITE_NOT_FOUND',
  'METHOD_NOT_ALLOWED',
  'NO_DEVICE',
  'NOT_ACCEPTABLE',
  'NOT_FOUND',
  'NOT_RESTORABLE',
  'OPTION_EXPIRY_IN_PAST',
  'OPTION_HELD',
  'OPTION_IN_PAST',
  'OVERRIDE_OUT_OF_RANGE',
  'OWNED_PENSIONS_CHANGED',
  'OWNER_CANNOT_LEAVE',
  'PHONE_TAKEN',
  'PROVIDER_NOT_SUPPORTED',
  'PUSH_UNAVAILABLE',
  'RANGE_TOO_LARGE',
  'REFRESH_INVALID',
  'REFRESH_REUSED',
  'REQUEST_REJECTED',
  'ROOM_ARCHIVED',
  'ROOM_HAS_FUTURE_STAYS',
  'ROOM_LIMIT',
  'ROOM_NAME_TAKEN',
  'SAME_GUEST',
  'STAY_CANCELLED',
  'STAY_CHANGED',
  'STAY_CONFLICT',
  'STAY_TOO_LONG',
  'TOO_MANY_ATTEMPTS',
  'TOO_MANY_REQUESTS',
  'UNAUTHENTICATED',
  'UNSUPPORTED_MEDIA_TYPE',
  'VALIDATION_FAILED',
];

test('known code maps to its message', () => {
  expect(errorMessage(httpError('INSUFFICIENT_ROLE'), t)).toBe(tr.errors.INSUFFICIENT_ROLE);
});

test('unknown code falls back to UNKNOWN', () => {
  expect(errorMessage(httpError('SOMETHING_NEW'), t)).toBe(tr.errors.UNKNOWN);
  expect(errorMessage(new Error('boom'), t)).toBe(tr.errors.UNKNOWN);
  expect(errorMessage('weird', t)).toBe(tr.errors.UNKNOWN);
});

test('network error maps to NETWORK', () => {
  expect(errorMessage(new ApiError({ kind: 'network', code: 'NETWORK' }), t)).toBe(tr.errors.NETWORK);
});

test('identity provider outage message', () => {
  const code = 'IDENTITY_PROVIDER_UNAVAILABLE';
  const error = new ApiError({ kind: 'http', status: 503, code, problem: { code } });
  expect(errorMessage(error, t)).toBe("Google'a şu an ulaşılamıyor. Biraz sonra tekrar deneyin.");
});

test('ROOM_NAME_TAKEN lists names', () => {
  const message = errorMessage(httpError('ROOM_NAME_TAKEN', { names: ['105', '106'] }), t);
  expect(message).toContain('Oda 105, Oda 106');
});

test('every backend error code has a message', () => {
  const errors = tr.errors as Record<string, string>;
  const missing = [...BACKEND_CODES, 'NETWORK', 'UNKNOWN'].filter((code) => typeof errors[code] !== 'string');
  expect(missing).toEqual([]);
});
