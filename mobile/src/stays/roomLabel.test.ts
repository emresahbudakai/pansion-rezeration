import { bedsLabel, roomLabel } from './roomLabel';

describe('roomLabel', () => {
  it.each([
    ['101', 'Oda 101'],
    ['A3', 'Oda A3'],
    ['3B', 'Oda 3B'],
    ['Bahçe evi', 'Bahçe evi'],
    ['Oda 5', 'Oda 5'],
    ['  7 ', 'Oda 7'],
    ['  Bahçe evi ', 'Bahçe evi'],
  ])('%j -> %j', (name, expected) => {
    expect(roomLabel(name)).toBe(expected);
  });
});

describe('bedsLabel', () => {
  it('formats the bed count', () => {
    expect(bedsLabel(3)).toBe('3 kişilik');
  });
});
