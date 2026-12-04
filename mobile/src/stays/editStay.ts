import type { components } from '@/api/schema';

import { liraToMinor } from './bookingForm';

export type StayDetail = components['schemas']['StayDetail'];
export type UpdateStayRequest = components['schemas']['UpdateStayRequest'];
export type UpdateGuestRequest = components['schemas']['UpdateGuestRequest'];

/** What the edit form holds. Days are 'YYYY-MM-DD'; the deposit amount is typed lira text. */
export type EditValues = {
  roomId: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
  depositReceived: boolean;
  depositAmount: string;
  name: string;
  phone: string;
  note: string;
};

/** 15050 -> '150,50', 15000 -> '150'. */
export function minorToLira(minor: number): string {
  const lira = Math.floor(minor / 100);
  const kurus = minor % 100;
  return kurus === 0 ? String(lira) : `${lira},${String(kurus).padStart(2, '0')}`;
}

/** The form's starting values for a stay. */
export function editValuesOf(stay: StayDetail): EditValues {
  return {
    roomId: stay.roomId,
    checkIn: stay.checkIn,
    checkOut: stay.checkOut,
    guestCount: stay.guestCount,
    depositReceived: stay.depositReceived,
    depositAmount: stay.depositAmountMinor != null ? minorToLira(stay.depositAmountMinor) : '',
    name: stay.guest.name,
    phone: stay.guest.phone ?? '',
    note: stay.guest.note ?? '',
  };
}

/**
 * The stay was re-read (e.g. after 409 STAY_CHANGED): fields the user has not touched take the fresh value, so a
 * later save never writes back someone else's change; fields the user edited keep what they typed.
 */
export function rebaseEdit(form: EditValues, oldBase: EditValues, newBase: EditValues): EditValues {
  const next = { ...form };
  for (const key of Object.keys(form) as (keyof EditValues)[]) {
    if (form[key] === oldBase[key]) (next as Record<string, unknown>)[key] = newBase[key];
  }
  return next;
}

/** Only the stay fields that differ from `original`; null when nothing changed (no request). */
export function buildStayPatch(
  original: StayDetail,
  form: EditValues & { depositTracking: boolean },
): UpdateStayRequest | null {
  const patch: UpdateStayRequest = { overrideOptions: false };
  let changed = false;
  if (form.roomId !== original.roomId) {
    patch.roomId = form.roomId;
    changed = true;
  }
  if (form.checkIn !== original.checkIn) {
    patch.checkIn = form.checkIn;
    changed = true;
  }
  if (form.checkOut !== original.checkOut) {
    patch.checkOut = form.checkOut;
    changed = true;
  }
  if (form.guestCount !== original.guestCount) {
    patch.guestCount = form.guestCount;
    changed = true;
  }
  if (form.depositTracking) {
    if (form.depositReceived !== original.depositReceived) {
      patch.depositReceived = form.depositReceived;
      changed = true;
    }
    const minor = form.depositReceived ? liraToMinor(form.depositAmount) : null;
    if (minor !== null && minor !== original.depositAmountMinor) {
      patch.depositAmountMinor = minor;
      changed = true;
    }
  }
  return changed ? patch : null;
}

/** Only the guest fields that differ (trimmed); null when nothing changed. A blank name or phone is not sent. */
export function buildGuestPatch(
  original: StayDetail['guest'],
  form: Pick<EditValues, 'name' | 'phone' | 'note'>,
): UpdateGuestRequest | null {
  const patch: UpdateGuestRequest = {};
  const name = form.name.trim();
  const phone = form.phone.trim();
  const note = form.note.trim();
  if (name !== '' && name !== original.name) patch.name = name;
  if (phone !== '' && phone !== (original.phone ?? '')) patch.phone = phone;
  if (note !== (original.note ?? '')) patch.note = note;
  return Object.keys(patch).length > 0 ? patch : null;
}
