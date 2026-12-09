export type GridRoom = { id: string; name: string };
export type GridGroup = { id: string; name: string; isDefault: boolean; rooms: GridRoom[] };

export type GridRow =
  | { kind: 'group'; key: string; group: GridGroup }
  | { kind: 'room'; key: string; room: GridRoom };

/** Day columns that fit on screen; the rest is reached by scrolling right. */
export const VISIBLE_DAYS = 5;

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
export function gridSizes(width: number, fontScale: number): GridSizes {
  const scale = Math.max(1, fontScale);
  const roomColWidth = Math.round(80 * Math.min(scale, 1.5));
  return {
    rowHeight: 48 * scale,
    // Two lines: weekday (or BUGÜN) over the day number.
    headerHeight: 44 * scale,
    groupHeaderHeight: 32 * scale,
    roomColWidth,
    dayWidth: Math.max(0, width - roomColWidth) / VISIBLE_DAYS,
  };
}

/** The row sequence shared by the fixed column and the body: a header row per named kat, then its rooms. */
export function gridRows(groups: GridGroup[]): GridRow[] {
  const rows: GridRow[] = [];
  for (const group of groups) {
    if (!group.isDefault) rows.push({ kind: 'group', key: `group-${group.id}`, group });
    for (const room of group.rooms) rows.push({ kind: 'room', key: `room-${room.id}`, room });
  }
  return rows;
}

export function rowHeight(row: GridRow, sizes: GridSizes): number {
  return row.kind === 'group' ? sizes.groupHeaderHeight : sizes.rowHeight;
}
