import { barText } from './barText';

test('a wide bar shows the full name', () => {
  expect(barText('Ayşe Yılmaz', 150, 1)).toBe('Ayşe Yılmaz');
});

test('a narrow bar shows the initials', () => {
  expect(barText('Ayşe Yılmaz', 40, 1)).toBe('AY');
});

test('a large font needs more room', () => {
  expect(barText('Ayşe Yılmaz', 80, 1)).toBe('Ayşe Yılmaz');
  expect(barText('Ayşe Yılmaz', 80, 1.5)).toBe('AY');
});
