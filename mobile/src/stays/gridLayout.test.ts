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

test('sizes: five day columns fill the width next to the room column', () => {
  const s = gridSizes(400, 1);
  expect(s.dayWidth * VISIBLE_DAYS + s.roomColWidth).toBeCloseTo(400);
  expect(s.rowHeight).toBe(48);
});

test('sizes: rows and header grow with the font scale, never shrink below the base', () => {
  const small = gridSizes(400, 0.8);
  const big = gridSizes(400, 1.5);
  expect(small.rowHeight).toBe(48);
  expect(big.rowHeight).toBeGreaterThan(small.rowHeight);
  expect(big.headerHeight).toBeGreaterThan(small.headerHeight);
  expect(big.groupHeaderHeight).toBeGreaterThan(small.groupHeaderHeight);
});
