import i18n from '../i18n';
import { shareText } from './share';

const t = i18n.t.bind(i18n);

test('share text lists all rooms and skips missing location', () => {
  const base = {
    pensionName: 'Çamlık Pansiyon',
    checkIn: '2026-12-05',
    checkOut: '2026-12-08',
    rooms: [{ name: '103', guestCount: 3 }],
  };
  expect(shareText({ ...base, locationUrl: 'https://maps.app.goo.gl/abc' }, t)).toBe(
    'Çamlık Pansiyon: 5–8 Aralık (3 gece), Oda 103, 3 kişi. Konum: https://maps.app.goo.gl/abc İyi yolculuklar.',
  );
  expect(shareText({ ...base, locationUrl: null }, t)).toBe('Çamlık Pansiyon: 5–8 Aralık (3 gece), Oda 103, 3 kişi. İyi yolculuklar.');

  const two = shareText({ ...base, rooms: [{ name: '103', guestCount: 3 }, { name: '104', guestCount: 2 }] }, t);
  expect(two).toContain('Oda 103, 3 kişi; Oda 104, 2 kişi');
  expect(two).not.toContain('Konum');
});

test('rooms on different dates each get their own dates', () => {
  const text = shareText(
    {
      pensionName: 'Çamlık Pansiyon',
      checkIn: '2026-12-05',
      checkOut: '2026-12-10',
      rooms: [
        { name: '103', guestCount: 3, checkIn: '2026-12-05', checkOut: '2026-12-10' },
        { name: '104', guestCount: 2, checkIn: '2026-12-05', checkOut: '2026-12-07' },
      ],
    },
    t,
  );
  expect(text).toBe('Çamlık Pansiyon: Oda 103, 3 kişi, 5–10 Aralık (5 gece); Oda 104, 2 kişi, 5–7 Aralık (2 gece). İyi yolculuklar.');
  // Same dates on every room: the short form.
  const same = shareText(
    {
      pensionName: 'Çamlık Pansiyon',
      checkIn: '2026-12-05',
      checkOut: '2026-12-08',
      rooms: [
        { name: '103', guestCount: 3, checkIn: '2026-12-05', checkOut: '2026-12-08' },
        { name: '104', guestCount: 2, checkIn: '2026-12-05', checkOut: '2026-12-08' },
      ],
    },
    t,
  );
  expect(same).toBe('Çamlık Pansiyon: 5–8 Aralık (3 gece), Oda 103, 3 kişi; Oda 104, 2 kişi. İyi yolculuklar.');
});
