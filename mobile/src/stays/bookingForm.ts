import type { components } from '@/api/schema';

export type CreateBookingRequest = components['schemas']['CreateBookingRequest'];

export type RoomLine = { roomId: string; guestCount: number };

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

const LIRA_RE = /^(\d+)(?:[.,](\d{1,2}))?$/;

/** '150' -> 15000, '150,5' -> 15050. Empty or not a plain amount -> null. Integer math only. */
export function liraToMinor(text: string): number | null {
  const m = LIRA_RE.exec(text.trim());
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

export function buildBookingRequest(form: BookingForm): CreateBookingRequest {
  const option = form.option && !isPastArrival(form.checkIn, form.today);
  const depositReceived = form.depositTracking && form.depositReceived;
  const req: CreateBookingRequest = {
    phone: form.phone.trim(),
    name: form.name.trim(),
    checkIn: form.checkIn,
    checkOut: form.checkOut,
    rooms: form.rooms.map((r) => ({ roomId: r.roomId, guestCount: r.guestCount })),
    option,
    depositReceived,
    overrideOptions: false,
  };
  const note = form.note.trim();
  if (note !== '') req.note = note;
  if (option && form.optionExpiresAt) req.optionExpiresAt = form.optionExpiresAt;
  if (needsGuestPresent(form.checkIn, form.checkOut, form.today) && form.guestPresent !== null) {
    req.guestPresent = form.guestPresent;
  }
  if (depositReceived) {
    const minor = liraToMinor(form.depositAmount);
    if (minor !== null) req.depositAmountMinor = minor;
  }
  return req;
}
