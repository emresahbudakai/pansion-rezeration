import fs from 'fs';
import path from 'path';

// One button look everywhere: screens use the shared Button / IconButton / Fab from src/ui.
// - TextLink is gone; small in-form actions are secondary Buttons.
// - A quiet Button only ever says "Vazgeç" (t('common.cancel')).
// - No hand-made Pressable with the button role outside src/ui; tappable surfaces that are not buttons are listed
//   in SURFACES with the reason.
const SURFACES: Record<string, string> = {
  'src/stays/OccupancyGrid.tsx': 'a stay bar in the occupancy grid is a tappable chart surface, not a button',
  'src/stays/DayRooms.tsx': 'a day of the strip and a room box are tappable calendar surfaces, not buttons',
  'src/guests/GuestBook.tsx': 'a guest of the book is a tappable list row that opens its actions',
  'src/stays/RoomCard.tsx': 'the collapsed room summary row is a tappable list row that expands the card',
};

const ROOT = path.resolve(__dirname, '..', '..');

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const rel = (file: string) => path.relative(ROOT, file).split(path.sep).join('/');

const files = [...walk(path.join(ROOT, 'app')), ...walk(path.join(ROOT, 'src'))]
  .map((f) => ({ file: rel(f), source: fs.readFileSync(f, 'utf8') }))
  .filter(({ file }) => /\.tsx?$/.test(file) && !file.startsWith('src/ui/') && !file.startsWith('src/__tests__/') && !/\.test\.tsx?$/.test(file));

test('TextLink no longer exists', () => {
  expect(files.filter(({ source }) => source.includes('TextLink')).map((f) => f.file)).toEqual([]);
});

test('every quiet Button is the cancel button', () => {
  const bad: string[] = [];
  for (const { file, source } of files) {
    for (const tag of source.match(/<Button\b(?:(?!\/>)[\s\S])*?variant="quiet"[\s\S]*?\/>/g) ?? []) {
      if (!tag.includes("title={t('common.cancel')}")) bad.push(`${file}: ${tag.replace(/\s+/g, ' ')}`);
    }
  }
  expect(bad).toEqual([]);
});

test('no hand-made button Pressables outside src/ui', () => {
  const found = files
    .filter(({ source }) => /<(Pressable|TouchableOpacity)\b[^>]*accessibilityRole="button"/s.test(source))
    .map((f) => f.file)
    .filter((f) => !(f in SURFACES));
  expect(found).toEqual([]);
});

// Confirmations use the app's own dialog (useConfirm / useChoice from src/ui/Dialog), never the system alert.
test('no Alert.alert outside tests', () => {
  const all = [...walk(path.join(ROOT, 'app')), ...walk(path.join(ROOT, 'src'))]
    .map((f) => ({ file: rel(f), source: fs.readFileSync(f, 'utf8') }))
    .filter(({ file }) => /\.tsx?$/.test(file) && !file.startsWith('src/__tests__/') && !/\.test\.tsx?$/.test(file));
  expect(all.filter(({ source }) => /\bAlert\.alert\b/.test(source)).map((f) => f.file)).toEqual([]);
});
