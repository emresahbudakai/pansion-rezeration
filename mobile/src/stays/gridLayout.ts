export type GridRoom = { id: string; name: string };
export type GridGroup = { id: string; name: string; isDefault: boolean; rooms: GridRoom[] };

export type GridRow =
  | { kind: 'group'; key: string; group: GridGroup }
  | { kind: 'room'; key: string; room: GridRoom; /** Rooms of a kat take turns, starting plain. */ shaded: boolean };

/** Day columns that fit on screen: five and the edge of the next one, which shows that the days scroll. */
export const VISIBLE_DAYS = 5.3;

// Plain room numbers need a narrow column, named rooms ("Bahçe odası") a wider one.
const NUMBER_COL = 48;
const NAME_COL = 80;
const NUMBER_LENGTH = 4;

export type GridSizes = {
  rowHeight: number;
  headerHeight: number;
  groupHeaderHeight: number;
  roomColWidth: number;
  dayWidth: number;
};

/**
 * The one set of sizes the fixed room column, the date header and the scrolling body all use, so their rows and
 * columns line up exactly. Heights grow with the user's font size so one line of text always fits.
 */
export function gridSizes(width: number, fontScale: number, roomNames: string[]): GridSizes {
  const scale = Math.max(1, fontScale);
  const short = roomNames.every((n) => n.trim().length <= NUMBER_LENGTH);
  const roomColWidth = Math.round((short ? NUMBER_COL : NAME_COL) * Math.min(scale, 1.5));
  return {
    rowHeight: 48 * scale,
    // Three lines: weekday (or Bugün), the day number in its circle, the free rooms.
    headerHeight: 76 * scale,
    groupHeaderHeight: 36 * scale,
    roomColWidth,
    dayWidth: Math.max(0, width - roomColWidth) / VISIBLE_DAYS,
  };
}

/** The row sequence shared by the fixed column and the body: a header row per named kat, then its rooms. */
export function gridRows(groups: GridGroup[]): GridRow[] {
  const rows: GridRow[] = [];
  for (const group of groups) {
    if (!group.isDefault) rows.push({ kind: 'group', key: `group-${group.id}`, group });
    group.rooms.forEach((room, i) => rows.push({ kind: 'room', key: `room-${room.id}`, room, shaded: i % 2 === 1 }));
  }
  return rows;
}

export function rowHeight(row: GridRow, sizes: GridSizes): number {
  return row.kind === 'group' ? sizes.groupHeaderHeight : sizes.rowHeight;
}
