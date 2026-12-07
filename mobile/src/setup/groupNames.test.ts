import { availablePresets, GROUP_PRESETS, groupNameTaken, normalizeGroupName } from './groupNames';

test.each(['2.KAT', '2. kat', ' 2 kat ', '2kat', '2 . Kat', '02 kat', '02.KAT'])('"%s" becomes "2. Kat"', (raw) => {
  expect(normalizeGroupName(raw)).toBe('2. Kat');
});

test('zemin variants become "Zemin Kat"', () => {
  expect(normalizeGroupName('zemin')).toBe('Zemin Kat');
  expect(normalizeGroupName('ZEMİN  KAT')).toBe('Zemin Kat');
  expect(normalizeGroupName('ZEMIN')).toBe('Zemin Kat');
  expect(normalizeGroupName('ZEMIN KAT')).toBe('Zemin Kat');
});

test('other names are title cased with Turkish rules and single spaces', () => {
  expect(normalizeGroupName('bahçe evi')).toBe('Bahçe Evi');
  expect(normalizeGroupName('istasyon')).toBe('İstasyon');
  expect(normalizeGroupName('  ILGAZ   tarafı ')).toBe('Ilgaz Tarafı');
  expect(normalizeGroupName('   ')).toBe('');
});

test('presets are already normalized', () => {
  for (const p of GROUP_PRESETS) expect(normalizeGroupName(p)).toBe(p);
});

test('a taken name is found after normalizing both sides', () => {
  expect(groupNameTaken('2.kat', ['2. Kat'])).toBe(true);
  expect(groupNameTaken('2.kat', ['2. kat'])).toBe(true);
  expect(groupNameTaken('3. Kat', ['2. Kat'])).toBe(false);
  expect(groupNameTaken('', [''])).toBe(false);
});

test('presets already used as group names are hidden', () => {
  expect(availablePresets(['1. Kat', 'bahçe', ''])).toEqual(
    GROUP_PRESETS.filter((p) => p !== '1. Kat' && p !== 'Bahçe'),
  );
});
