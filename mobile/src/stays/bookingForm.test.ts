import { anyNeedsGuestPresent, anyPastArrival, buildBookingRequest, firstArrival, liraToMinor, needsGuestPresent, type BookingForm } from './bookingForm';

const base: BookingForm = {
  today: '2026-12-05',
  phone: '  0532 111 22 33 ',
  name: '  Fatma Yılmaz ',
  note: '  Konyalı ',
  checkIn: '2026-12-10',
  checkOut: '2026-12-12',
  rooms: [
    { roomId: 'r-1', guestCount: 2, ownDates: null },
    { roomId: 'r-3', guestCount: 4, ownDates: null },
  ],
  option: false,
  optionExpiresAt: undefined,
  guestPresent: null,
  depositTracking: true,
  depositReceived: true,
  depositAmount: ' 150 ',
};

test('builds request with trimmed fields and minor deposit', () => {
  expect(buildBookingRequest(base)).toEqual({
    phone: '0532 111 22 33',
    name: 'Fatma Yılmaz',
    note: 'Konyalı',
    checkIn: '2026-12-10',
    checkOut: '2026-12-12',
    rooms: [
      { roomId: 'r-1', guestCount: 2 },
      { roomId: 'r-3', guestCount: 4 },
    ],
    option: false,
    depositReceived: true,
    depositAmountMinor: 15000,
    overrideOptions: false,
  });
  expect(buildBookingRequest({ ...base, depositAmount: '150,5' }).depositAmountMinor).toBe(15050);
  expect(liraToMinor('1250.75')).toBe(125075);
  expect(liraToMinor('1.500')).toBeNull();
  expect(liraToMinor('abc')).toBeNull();
  // An option carries its expiry.
  const option = buildBookingRequest({ ...base, option: true, optionExpiresAt: '2026-12-06T15:00:00.000Z' });
  expect(option.option).toBe(true);
  expect(option.optionExpiresAt).toBe('2026-12-06T15:00:00.000Z');
});

test('omits empty note and deposit when tracking is off', () => {
  const req = buildBookingRequest({ ...base, note: '   ', depositTracking: false, depositReceived: true, depositAmount: '150' });
  expect(req).not.toHaveProperty('note');
  expect(req.depositReceived).toBe(false);
  expect(req).not.toHaveProperty('depositAmountMinor');
  // Tracking on but no deposit taken: no amount either.
  const notTaken = buildBookingRequest({ ...base, depositReceived: false, depositAmount: '150' });
  expect(notTaken.depositReceived).toBe(false);
  expect(notTaken).not.toHaveProperty('depositAmountMinor');
  expect(notTaken).not.toHaveProperty('optionExpiresAt');
  expect(notTaken).not.toHaveProperty('guestPresent');
});

test('guestPresent required only when today is inside the stay', () => {
  // arrival < today < departure
  expect(needsGuestPresent('2026-12-03', '2026-12-07', '2026-12-05')).toBe(true);
  // arrival today: not a past entry
  expect(needsGuestPresent('2026-12-05', '2026-12-07', '2026-12-05')).toBe(false);
  // departure today or earlier: the stay is over, no question
  expect(needsGuestPresent('2026-12-01', '2026-12-05', '2026-12-05')).toBe(false);
  expect(needsGuestPresent('2026-12-01', '2026-12-03', '2026-12-05')).toBe(false);
  // future stay
  expect(needsGuestPresent('2026-12-10', '2026-12-12', '2026-12-05')).toBe(false);

  const inside = { ...base, checkIn: '2026-12-03', checkOut: '2026-12-07' };
  expect(buildBookingRequest({ ...inside, guestPresent: true }).guestPresent).toBe(true);
  expect(buildBookingRequest({ ...inside, guestPresent: false }).guestPresent).toBe(false);
  // Outside the window the answer is never sent, and a past arrival is never an option.
  const over = { ...base, checkIn: '2026-12-01', checkOut: '2026-12-03', guestPresent: true, option: true, optionExpiresAt: 'x' };
  const req = buildBookingRequest(over);
  expect(req).not.toHaveProperty('guestPresent');
  expect(req.option).toBe(false);
  expect(req).not.toHaveProperty('optionExpiresAt');
});

test('a room with its own dates sends its own range, the others none', () => {
  const req = buildBookingRequest({
    ...base,
    rooms: [
      { roomId: 'r-1', guestCount: 2, ownDates: null },
      { roomId: 'r-3', guestCount: 4, ownDates: { checkIn: '2026-12-10', nights: 5 } },
    ],
  });
  expect(req.checkIn).toBe('2026-12-10');
  expect(req.checkOut).toBe('2026-12-12');
  expect(req.rooms).toEqual([
    { roomId: 'r-1', guestCount: 2 },
    { roomId: 'r-3', guestCount: 4, checkIn: '2026-12-10', checkOut: '2026-12-15' },
  ]);
});

test('past-arrival rules look at every room range', () => {
  // The common range is ahead, but room r-3 arrived two days ago and is still in the house.
  const form = {
    ...base,
    rooms: [
      { roomId: 'r-1', guestCount: 2, ownDates: null },
      { roomId: 'r-3', guestCount: 4, ownDates: { checkIn: '2026-12-03', nights: 4 } },
    ],
    option: true,
    optionExpiresAt: 'x',
    guestPresent: true,
  };
  expect(anyNeedsGuestPresent(form)).toBe(true);
  expect(anyPastArrival(form)).toBe(true);
  const req = buildBookingRequest(form);
  expect(req.guestPresent).toBe(true);
  expect(req.option).toBe(false);
  expect(req).not.toHaveProperty('optionExpiresAt');
  expect(anyNeedsGuestPresent(base)).toBe(false);
  expect(anyPastArrival(base)).toBe(false);
});

test('when every room has its own dates, the common range does not count', () => {
  // The common range started yesterday, but both rooms arrive later: no presence question, option allowed.
  const form = {
    ...base,
    checkIn: '2026-12-04',
    checkOut: '2026-12-08',
    rooms: [
      { roomId: 'r-1', guestCount: 2, ownDates: { checkIn: '2026-12-09', nights: 2 } },
      { roomId: 'r-3', guestCount: 4, ownDates: { checkIn: '2026-12-07', nights: 1 } },
    ],
  };
  expect(anyNeedsGuestPresent(form)).toBe(false);
  expect(anyPastArrival(form)).toBe(false);
  expect(firstArrival(form)).toBe('2026-12-07');
  expect(buildBookingRequest({ ...form, option: true, optionExpiresAt: 'x' }).option).toBe(true);
  // With no room yet, the common range is all there is.
  expect(firstArrival({ ...base, rooms: [] })).toBe('2026-12-10');
});
