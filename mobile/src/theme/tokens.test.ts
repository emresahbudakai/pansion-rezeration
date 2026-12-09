import { light } from './colors';
import { elevation, hit, radius, space, type } from './tokens';

test('space scale is increasing', () => {
  const v = [space.xs, space.sm, space.md, space.lg, space.xl, space.xxl];
  expect([...v].sort((a, b) => a - b)).toEqual(v);
  expect(new Set(v).size).toBe(v.length);
});

test('radius pill is the largest', () => {
  expect(radius.pill).toBeGreaterThan(radius.xl);
});

test('label style is uppercase', () => {
  expect(type.label.textTransform).toBe('uppercase');
});

test('elevation gives an Android elevation', () => {
  expect(elevation(light).elevation).toBeGreaterThan(0);
});

test('hit target minimum is 44', () => {
  expect(hit.min).toBe(44);
});
