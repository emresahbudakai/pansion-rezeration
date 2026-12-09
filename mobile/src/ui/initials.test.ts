import { initials } from './initials';

test.each([
  ['Ahmet Yılmaz', 'AY'],
  ['Mehmet Ali Karaosmanoğlu', 'MK'],
  ['ismail özkan', 'İÖ'],
  ['ılgın', 'I'],
  ['  Zeynep   Kaya ', 'ZK'],
  ['', ''],
  ['   ', ''],
])('initials(%p) is %p', (name, expected) => {
  expect(initials(name)).toBe(expected);
});
