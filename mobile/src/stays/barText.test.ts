import { barText, shortName } from './barText';

const text = (width: number, fontScale = 1) => barText('Ayşe Yılmaz', '2 kişi, 5 gece', width, fontScale);

test('a wide bar shows the full name and the people and nights', () => {
  expect(text(100)).toEqual({ name: 'Ayşe Yılmaz', detail: '2 kişi, 5 gece' });
});

test('a narrower bar drops the second line and shortens to the first name, then the initials', () => {
  expect(text(82)).toEqual({ name: 'Ayşe Yılmaz', detail: null });
  expect(text(40)).toEqual({ name: 'Ayşe', detail: null });
  expect(text(20)).toEqual({ name: 'AY', detail: null });
});

test('a large font needs more room', () => {
  expect(text(100, 1.5)).toEqual({ name: 'Ayşe', detail: null });
});

test('shortName keeps the first name and the last initial', () => {
  expect(shortName('Mehmet Ali  Kaya')).toBe('Mehmet K.');
  expect(shortName('ayşe inan')).toBe('ayşe İ.');
  expect(shortName('Osman')).toBe('Osman');
});
