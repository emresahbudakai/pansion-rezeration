import fs from 'fs';
import path from 'path';

// Screens and parts outside src/ui and src/theme must take colours, sizes and spacing from the theme tokens.
// PENDING lists files not yet migrated (paths relative to mobile/, forward slashes). Migration tasks delete
// their entries; the list may only shrink.
const PENDING: string[] = [
  'app/(app)/(tabs)/(guests)/guests.tsx',
  'app/(app)/(tabs)/(occupancy)/occupancy.tsx',
  'app/(app)/(tabs)/(occupancy,today,guests)/guests/[gid].tsx',
  'app/(app)/(tabs)/(occupancy,today,guests)/stays/[sid]/index.tsx',
  'app/(app)/(tabs)/(today)/today.tsx',
  'app/(app)/(tabs)/settings/index.tsx',
  'app/(app)/(tabs)/settings/member/[uid].tsx',
  'app/(app)/(tabs)/settings/pension.tsx',
  'app/(app)/(tabs)/settings/room/[rid].tsx',
  'app/(app)/(tabs)/settings/rooms.tsx',
  'app/(app)/(tabs)/settings/team.tsx',
  'app/(app)/stays/[sid]/edit.tsx',
  'app/(app)/stays/new.tsx',
  'app/_layout.tsx',
  'app/choose-pension.tsx',
  'app/onboarding/index.tsx',
  'app/setup/index.tsx',
  'app/sign-in.tsx',
  'app/update-required.tsx',
  'src/settings/StayList.tsx',
  'src/setup/GroupChips.tsx',
  'src/setup/RoomTiles.tsx',
  'src/stays/CheckInSheet.tsx',
  'src/stays/OccupancyGrid.tsx',
  'src/stays/OccupancySearch.tsx',
  'src/stays/RoomCard.tsx',
];

const ROOT = path.resolve(__dirname, '..', '..');

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function rel(file: string): string {
  return path.relative(ROOT, file).split(path.sep).join('/');
}

function isExempt(r: string): boolean {
  return (
    r.startsWith('src/ui/') ||
    r.startsWith('src/theme/') ||
    r.startsWith('src/__tests__/') ||
    /\.test\.tsx?$/.test(r)
  );
}

const HEX = /['"]#[0-9a-fA-F]{3,8}(?![0-9a-zA-Z])/;
const RGBA = /rgba\(/;
const SIZE_PROP = /\b(fontSize|fontWeight|lineHeight|border\w*Radius)\s*:\s*['"]?-?\.?\d/;
const FONT_WEIGHT_KEYWORD = /\bfontWeight\s*:\s*['"](bold|normal)['"]/;
const SPACING_PROP = /\b(padding\w*|margin\w*|gap|rowGap|columnGap)\s*:\s*(-?\d*\.?\d+)/g;

function violations(source: string): string[] {
  const found: string[] = [];
  source.split(/\r?\n/).forEach((line, i) => {
    const code = line.trim();
    if (code.startsWith('//') || code.startsWith('*') || code.startsWith('/*')) return;
    const where = `line ${i + 1}: ${code}`;
    if (HEX.test(line)) found.push(`hex colour literal, ${where}`);
    if (RGBA.test(line)) found.push(`rgba( literal, ${where}`);
    if (SIZE_PROP.test(line) || FONT_WEIGHT_KEYWORD.test(line)) found.push(`numeric fontSize/fontWeight/lineHeight/borderRadius, ${where}`);
    if ([...line.matchAll(SPACING_PROP)].some((m) => Number(m[2]) !== 0)) found.push(`numeric padding/margin/gap other than 0, ${where}`);
  });
  return found;
}

const files = [...walk(path.join(ROOT, 'app')), ...walk(path.join(ROOT, 'src'))]
  .filter((f) => /\.tsx?$/.test(f))
  .map(rel)
  .filter((r) => !isExempt(r))
  .sort();

describe('style guard matcher', () => {
  it('flags every non-zero spacing value on a line', () => {
    expect(violations('{ paddingTop: 0, paddingBottom: 12 }')).toHaveLength(1);
    expect(violations('{ margin: 0, gap: 8 }')).toHaveLength(1);
  });
  it('allows zero spacing and flags font weight keywords', () => {
    expect(violations('{ margin: 0 }')).toHaveLength(0);
    expect(violations("{ fontWeight: 'bold' }")).toHaveLength(1);
    expect(violations('{ color: colors.text }')).toHaveLength(0);
  });
});

describe('style guard', () => {
  it('no literal colours/sizes outside theme and ui (files not in PENDING)', () => {
    const failures: string[] = [];
    for (const r of files) {
      if (PENDING.includes(r)) continue;
      const v = violations(fs.readFileSync(path.join(ROOT, r), 'utf8'));
      if (v.length > 0) failures.push(`${r}\n    ${v.join('\n    ')}`);
    }
    if (failures.length > 0) {
      throw new Error(
        `Literal colours/sizes found; use theme tokens (useTheme/space/radius/type), or add the file to PENDING:\n${failures.join('\n')}`,
      );
    }
  });

  it('every PENDING entry exists and still fails (delete the entry once migrated)', () => {
    const stale: string[] = [];
    for (const entry of PENDING) {
      const full = path.join(ROOT, entry);
      if (!files.includes(entry) || !fs.existsSync(full)) {
        stale.push(`${entry}: file no longer exists or is exempt; delete this entry from PENDING`);
      } else if (violations(fs.readFileSync(full, 'utf8')).length === 0) {
        stale.push(`${entry}: already passes the guard; delete this entry from PENDING`);
      }
    }
    if (stale.length > 0) throw new Error(`Stale PENDING entries:\n${stale.join('\n')}`);
  });
});
