import { gridRows, gridSizes, VISIBLE_DAYS } from './gridLayout';

const room = (id: string) => ({ id, name: id });

test('rows: a non-default kat gets a header row before its rooms, the default group does not', () => {
  const rows = gridRows([
    { id: 'g-1', name: 'Ana', isDefault: true, rooms: [room('101')] },
    { id: 'g-2', name: '2. Kat', isDefault: false, rooms: [room('201'), room('202')] },
  ]);
  expect(rows.map((r) => r.key)).toEqual(['room-101', 'group-g-2', 'room-201', 'room-202']);
  expect(rows.map((r) => r.kind)).toEqual(['room', 'group', 'room', 'room']);
});

test('rows: an empty kat keeps its header, an empty pension has no rows', () => {
  expect(gridRows([{ id: 'g-2', name: 'Bahçe', isDefault: false, rooms: [] }]).map((r) => r.key)).toEqual([
    'group-g-2',
  ]);
  expect(gridRows([])).toEqual([]);
  expect(gridRows([{ id: 'g-1', name: 'Ana', isDefault: true, rooms: [] }])).toEqual([]);
});

test('sizes: five day columns and the edge of the sixth fill the width next to the room column', () => {
  const s = gridSizes(400, 1, ['1', '101']);
  expect(s.dayWidth * VISIBLE_DAYS + s.roomColWidth).toBeCloseTo(400);
  expect(s.rowHeight).toBe(48);
});

test('sizes: rows and header grow with the font scale, never shrink below the base', () => {
  const small = gridSizes(400, 0.8, ['101']);
  const big = gridSizes(400, 1.5, ['101']);
  expect(small.rowHeight).toBe(48);
  expect(big.rowHeight).toBeGreaterThan(small.rowHeight);
  expect(big.headerHeight).toBeGreaterThan(small.headerHeight);
  expect(big.groupHeaderHeight).toBeGreaterThan(small.groupHeaderHeight);
});

test('sizes: a named room needs a wider room column than plain numbers', () => {
  expect(gridSizes(400, 1, ['101', 'Bahçe odası']).roomColWidth).toBeGreaterThan(gridSizes(400, 1, ['101', '102']).roomColWidth);
});

test('rows: every second room is shaded, each kat starts plain', () => {
  const rows = gridRows([
    { id: 'g-1', name: '1. Kat', isDefault: false, rooms: [room('101'), room('102'), room('103')] },
    { id: 'g-2', name: '2. Kat', isDefault: false, rooms: [room('201')] },
  ]);
  expect(rows.map((r) => (r.kind === 'room' ? r.shaded : null))).toEqual([null, false, true, false, null, false]);
});
