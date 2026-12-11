import { barAt, freeCounts, layoutBars, type OccupancyStay } from './layoutBars';

const stay = (over: Partial<OccupancyStay>): OccupancyStay => ({
  stayId: 'S',
  bookingId: 'B',
  roomId: 'R1',
  checkIn: '2026-12-06',
  checkOut: '2026-12-08',
  status: 'CONFIRMED',
  guestName: 'Ali Veli',
  guestCount: 2,
  paymentReceived: true,
  ...over,
});

const FROM = '2026-12-05';

test('stay inside the week', () => {
  const bars = layoutBars([stay({})], FROM, 7).get('R1')!;
  expect(bars).toHaveLength(1);
  expect(bars[0]).toMatchObject({ startCol: 1, span: 2, continuesBefore: false, continuesAfter: false });
});

test('stay starting before the week is clipped', () => {
  const bars = layoutBars([stay({ checkIn: '2026-12-03', checkOut: '2026-12-07' })], FROM, 7).get('R1')!;
  expect(bars[0]).toMatchObject({ startCol: 0, span: 2, continuesBefore: true, continuesAfter: false });
});

test('stay ending after the week is clipped', () => {
  const bars = layoutBars([stay({ checkIn: '2026-12-10', checkOut: '2026-12-15' })], FROM, 7).get('R1')!;
  expect(bars[0]).toMatchObject({ startCol: 5, span: 2, continuesBefore: false, continuesAfter: true });
});

test('checkout day is free for the next guest', () => {
  const a = stay({ stayId: 'A', checkIn: '2026-12-05', checkOut: '2026-12-07' });
  const b = stay({ stayId: 'B2', checkIn: '2026-12-07', checkOut: '2026-12-09' });
  const bars = layoutBars([b, a], FROM, 7).get('R1')!;
  expect(bars.map((x) => [x.stayId, x.startCol, x.span])).toEqual([
    ['A', 0, 2],
    ['B2', 2, 2],
  ]);
});

test('cancelled stays are skipped', () => {
  expect(layoutBars([stay({ status: 'CANCELLED' })], FROM, 7).size).toBe(0);
});

test('stays entirely outside the week are dropped', () => {
  const before = stay({ checkIn: '2026-12-01', checkOut: '2026-12-05' });
  const after = stay({ checkIn: '2026-12-12', checkOut: '2026-12-14' });
  expect(layoutBars([before, after], FROM, 7).size).toBe(0);
});

test('freeCounts: the nights of a stay are taken, its check-out day is free, cancelled stays do not count', () => {
  const bars = layoutBars([stay({}), stay({ stayId: 'X', roomId: 'R2', status: 'CANCELLED' })], FROM, 5);
  expect(freeCounts(['R1', 'R2'], bars, 5)).toEqual([2, 1, 1, 2, 2]);
  expect(barAt(bars.get('R1'), 2)?.stayId).toBe('S');
  expect(barAt(bars.get('R1'), 3)).toBeUndefined();
});
