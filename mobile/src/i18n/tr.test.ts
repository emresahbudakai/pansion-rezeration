import fs from 'fs';
import path from 'path';

import tr from './tr.json';

const root = path.resolve(__dirname, '../..');

function sourceFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    const isSource = /\.(ts|tsx)$/.test(entry.name) && !/\.test\.(ts|tsx)$/.test(entry.name);
    return isSource ? [full] : [];
  });
}

function lookup(key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => {
    if (node && typeof node === 'object') return (node as Record<string, unknown>)[part];
    return undefined;
  }, tr);
}

test('every key used in src and app exists in tr.json', () => {
  const used = new Set<string>();
  for (const file of [...sourceFiles(path.join(root, 'src')), ...sourceFiles(path.join(root, 'app'))]) {
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(/\bt\(\s*['"]([\w.]+)['"]/g)) {
      used.add(match[1]);
    }
  }
  expect(used.size).toBeGreaterThan(0);
  const missing = [...used].filter((key) => typeof lookup(key) !== 'string');
  expect(missing).toEqual([]);
});

test('errors has UNKNOWN and NETWORK', () => {
  expect(typeof lookup('errors.UNKNOWN')).toBe('string');
  expect(typeof lookup('errors.NETWORK')).toBe('string');
});
