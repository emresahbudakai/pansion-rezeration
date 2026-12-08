import type { components } from '@/api/schema';

import { addDays } from './dates';

export type CreateBookingRequest = components['schemas']['CreateBookingRequest'];

/** `ownDates`: this room's own arrival and nights; null means the booking's common dates. */
export type RoomLine = { roomId: string; guestCount: number; ownDates: { checkIn: string; nights: number } | null };

/** What the new-booking form holds. Days are 'YYYY-MM-DD'; `today` is the pension's today. */
export type BookingForm = {
  today: string;
  phone: string;
  name: string;
  note: string;
  checkIn: string;
  checkOut: string;
  rooms: RoomLine[];
  option: boolean;
  optionExpiresAt: string | undefined;
  guestPresent: boolean | null;
  depositTracking: boolean;
  depositReceived: boolean;
  /** Typed lira amount, e.g. '150' or '150,50'. */
  depositAmount: string;
};

/** Arrival already past and departure still ahead: the guest may or may not be in the house. */
export function needsGuestPresent(checkIn: string, checkOut: string, today: string): boolean {
  return checkIn < today && today < checkOut;
}

/** A past arrival is a ledger entry: it can never be an option. */
export function isPastArrival(checkIn: string, today: string): boolean {
  return checkIn < today;
}

/** The dates one room is booked for: its own, or the booking's common ones. */
export function roomRange(line: RoomLine, checkIn: string, checkOut: string): { checkIn: string; checkOut: string } {
  return line.ownDates
    ? { checkIn: line.ownDates.checkIn, checkOut: addDays(line.ownDates.checkIn, line.ownDates.nights) }
    : { checkIn, checkOut };
}

type Ranges = Pick<BookingForm, 'checkIn' | 'checkOut' | 'rooms' | 'today'>;

/** Each room's range, as the backend judges them; with no room yet, the common range. */
function ranges(form: Ranges) {
  return form.rooms.length > 0
    ? form.rooms.map((r) => roomRange(r, form.checkIn, form.checkOut))
    : [{ checkIn: form.checkIn, checkOut: form.checkOut }];
}

/** Any room is in the house right now: the presence question is asked once for all. */
export function anyNeedsGuestPresent(form: Ranges): boolean {
  return ranges(form).some((r) => needsGuestPresent(r.checkIn, r.checkOut, form.today));
}

/** Any room arrived before today: the booking cannot be an option. */
export function anyPastArrival(form: Ranges): boolean {
  return ranges(form).some((r) => isPastArrival(r.checkIn, form.today));
}

/** The earliest arrival among the rooms: the option should end before that guest comes. */
export function firstArrival(form: Ranges): string {
  return ranges(form).reduce((day, r) => (r.checkIn < day ? r.checkIn : day), ranges(form)[0].checkIn);
}

const LIRA_RE = /^(\d+)(?:[.,](\d{1,2}))?$/;

/** '150' -> 15000, '150,5' -> 15050. Empty or not a plain amount -> null. Integer math only. */
export function liraToMinor(text: string): number | null {
  const m = LIRA_RE.exec(text.trim());
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

export function buildBookingRequest(form: BookingForm): CreateBookingRequest {
  const option = form.option && !anyPastArrival(form);
  const depositReceived = form.depositTracking && form.depositReceived;
  const req: CreateBookingRequest = {
    phone: form.phone.trim(),
    name: form.name.trim(),
    checkIn: form.checkIn,
    checkOut: form.checkOut,
    rooms: form.rooms.map((r) =>
      r.ownDates
        ? { roomId: r.roomId, guestCount: r.guestCount, ...roomRange(r, form.checkIn, form.checkOut) }
        : { roomId: r.roomId, guestCount: r.guestCount },
    ),
    option,
    depositReceived,
    overrideOptions: false,
  };
  const note = form.note.trim();
  if (note !== '') req.note = note;
  if (option && form.optionExpiresAt) req.optionExpiresAt = form.optionExpiresAt;
  if (anyNeedsGuestPresent(form) && form.guestPresent !== null) {
    req.guestPresent = form.guestPresent;
  }
  if (depositReceived) {
    const minor = liraToMinor(form.depositAmount);
    if (minor !== null) req.depositAmountMinor = minor;
  }
  return req;
}
