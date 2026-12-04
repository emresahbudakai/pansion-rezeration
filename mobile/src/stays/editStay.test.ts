import { buildGuestPatch, buildStayPatch, editValuesOf, minorToLira, rebaseEdit, type EditValues, type StayDetail } from './editStay';

const stay: StayDetail = {
  id: 'S1',
  bookingId: 'B1',
  roomId: 'r-1',
  checkIn: '2026-12-06',
  checkOut: '2026-12-08',
  guestCount: 2,
  status: 'CONFIRMED',
  paymentReceived: false,
  depositReceived: false,
  roomName: '101',
  guest: { id: 'G1', name: 'Ali Veli', phone: '+905321112233', note: null },
  siblings: [],
};
const form = (over: Partial<EditValues & { depositTracking: boolean }> = {}) => ({ ...editValuesOf(stay), depositTracking: true, ...over });

test('only changed stay fields are sent', () => {
  expect(buildStayPatch(stay, form({ checkOut: '2026-12-10', name: 'Başka Ad' }))).toEqual({
    checkOut: '2026-12-10',
    overrideOptions: false,
  });
  expect(buildStayPatch(stay, form({ roomId: 'r-2', guestCount: 3 }))).toEqual({
    roomId: 'r-2',
    guestCount: 3,
    overrideOptions: false,
  });
});

test('no change gives null', () => {
  expect(buildStayPatch(stay, form())).toBeNull();
  expect(buildGuestPatch(stay.guest, form())).toBeNull();
  // Deposit fields are ignored when the pension does not track deposits.
  expect(buildStayPatch(stay, form({ depositTracking: false, depositReceived: true, depositAmount: '100' }))).toBeNull();
});

test('deposit amount converted to minor units', () => {
  expect(buildStayPatch(stay, form({ depositReceived: true, depositAmount: '150,5' }))).toEqual({
    depositReceived: true,
    depositAmountMinor: 15050,
    overrideOptions: false,
  });
  const paid = { ...stay, depositReceived: true, depositAmountMinor: 15050 };
  expect(editValuesOf(paid).depositAmount).toBe('150,50');
  expect(buildStayPatch(paid, { ...editValuesOf(paid), depositTracking: true })).toBeNull();
  expect(minorToLira(15000)).toBe('150');
});

test('guest patch carries only changed, trimmed guest fields', () => {
  expect(buildGuestPatch(stay.guest, form({ name: ' Ali Veli Kaya ' }))).toEqual({ name: 'Ali Veli Kaya' });
  expect(buildGuestPatch(stay.guest, form({ note: 'Konyalı', phone: '0532 999 88 77' }))).toEqual({
    note: 'Konyalı',
    phone: '0532 999 88 77',
  });
  expect(buildGuestPatch({ ...stay.guest, note: 'Eski' }, form({ note: '' }))).toEqual({ note: '' });
  expect(buildGuestPatch(stay.guest, form({ name: '  ', phone: '' }))).toBeNull();
});

test('rebase keeps typed fields and takes fresh values for untouched ones', () => {
  const oldBase = editValuesOf(stay);
  const typed = { ...oldBase, checkOut: '2026-12-10' };
  const fresh = editValuesOf({ ...stay, guestCount: 4, checkOut: '2026-12-09' });
  expect(rebaseEdit(typed, oldBase, fresh)).toEqual({ ...oldBase, guestCount: 4, checkOut: '2026-12-10' });
});
