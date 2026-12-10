import { barText } from './barText';

const text = (width: number, fontScale = 1) => barText('Ayşe Yılmaz', '5 gece', width, fontScale);

test('a wide bar shows the full name and the nights', () => {
  expect(text(150)).toBe('Ayşe Yılmaz : 5 gece');
});

test('without room for the nights the name stays whole; a narrow bar shows the initials', () => {
  expect(text(100)).toBe('Ayşe Yılmaz');
  expect(text(40)).toBe('AY');
});

test('a large font needs more room', () => {
  expect(text(150, 1.5)).toBe('Ayşe Yılmaz');
  expect(text(100, 1.5)).toBe('AY');
});
