import { dark, light, type Palette } from './colors';

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const pairs: [string, (c: Palette) => [string, string]][] = [
  ['text on background', (c) => [c.text, c.background]],
  ['text on surface', (c) => [c.text, c.surface]],
  ['textMuted on background', (c) => [c.textMuted, c.background]],
  ['textMuted on surface', (c) => [c.textMuted, c.surface]],
  ['onPrimary on primary', (c) => [c.onPrimary, c.primary]],
  ['onDanger on danger', (c) => [c.onDanger, c.danger]],
  ['primary on background', (c) => [c.primary, c.background]],
  ['attention on its soft fill', (c) => [c.status.attention.color, c.attentionSoft]],
  ['danger on background', (c) => [c.danger, c.background]],
  ['danger on surface', (c) => [c.danger, c.surface]],
  ['text on surfaceAlt', (c) => [c.text, c.surfaceAlt]],
  ['primary on surfaceAlt', (c) => [c.primary, c.surfaceAlt]],
  // The calendar's darkest tones are the hardest to read on.
  ['text on a table cell', (c) => [c.text, c.table.cells[2]]],
  ['text on a kat band', (c) => [c.text, c.table.group]],
  ['text on a table head', (c) => [c.text, c.table.heads[1]]],
  ['primary on a table head', (c) => [c.primary, c.table.heads[1]]],
  ['attention on a table head', (c) => [c.status.attention.color, c.table.heads[1]]],
  // Not a pair: danger on surfaceAlt (dark 3.67:1). Nothing draws danger on surfaceAlt; keep it that way.
  ['onPrimarySoft on primarySoft', (c) => [c.onPrimarySoft, c.primarySoft]],
  // Checked-out bar text over the tinted today column.
  ['textMuted on primarySoft', (c) => [c.textMuted, c.primarySoft]],
  ...(['option', 'confirmed', 'checkedIn', 'checkedOut', 'attention', 'unpaid'] as const).flatMap(
    (kind): [string, (c: Palette) => [string, string]][] => [
      [`${kind} onFill on fill`, (c) => [c.status[kind].onFill, c.status[kind].fill]],
      [`${kind} color on surface`, (c) => [c.status[kind].color, c.surface]],
    ],
  ),
];

describe.each([
  ['light', light],
  ['dark', dark],
])('%s palette contrast', (_name, palette) => {
  test.each(pairs)('%s is at least 4.5:1', (_label, pick) => {
    const [fg, bg] = pick(palette);
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});
