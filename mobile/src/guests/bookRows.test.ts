import { bookRows, letterOf, splitMatch } from './bookRows';

const rows = (...names: string[]) => bookRows(names.map((name) => ({ name }))).map((r) => (r.kind === 'letter' ? `[${r.letter}]` : r.guest.name));

test('Turkish order, one heading per letter', () => {
  expect(rows('Şule', 'Zeki', 'Çetin', 'Ilgaz', 'İsmail', 'ismet', 'Cemal', 'Selin', 'Hasan', 'ılgın')).toEqual([
    '[C]', 'Cemal', '[Ç]', 'Çetin', '[H]', 'Hasan', '[I]', 'Ilgaz', 'ılgın', '[İ]', 'İsmail', 'ismet', '[S]', 'Selin', '[Ş]', 'Şule', '[Z]', 'Zeki',
  ]);
});

test('a shorter first name comes before a longer one', () => {
  expect(rows('Alihan Er', 'Ali Veli', 'Ali Kaya')).toEqual(['[A]', 'Ali Kaya', 'Ali Veli', 'Alihan Er']);
});

test('foreign letters, hats and names without a letter', () => {
  expect(letterOf('Âdem')).toBe('A');
  expect(letterOf(' walter')).toBe('W');
  expect(letterOf('5. oda')).toBe('#');
  expect(letterOf('')).toBe('#');
  expect(rows('112 Acil', 'Zeki', 'Âdem', 'Ali')).toEqual(['[A]', 'Âdem', 'Ali', '[Z]', 'Zeki', '[#]', '112 Acil']);
});

test('the searched part is found as the backend finds it', () => {
  expect(splitMatch('Mehmet Şahin', 'sah')).toEqual(['Mehmet ', 'Şah', 'in']);
  expect(splitMatch('Işık Kaya', 'ISIK')).toEqual(['', 'Işık', ' Kaya']);
  expect(splitMatch('Ali Veli', '0532')).toEqual(['Ali Veli', '', '']);
  expect(splitMatch('Ali Veli', ' ')).toEqual(['Ali Veli', '', '']);
});
