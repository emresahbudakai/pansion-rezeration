import i18n from '../i18n';
import type { Problem } from '../api/errors';
import { conflictLines, optionHeldLines, shortName } from './conflicts';

const t = i18n.t.bind(i18n);

const conflict = {
  roomId: 'r-105',
  roomName: '105',
  stayId: 's-1',
  guestName: 'Fatma Yılmaz',
  checkIn: '2026-12-06',
  checkOut: '2026-12-08',
  status: 'CONFIRMED' as const,
};

test('conflict lines name the blocker and free rooms', () => {
  const problem: Problem = {
    code: 'STAY_CONFLICT',
    conflicts: [conflict],
    freeRooms: [
      { roomId: 'r-103', name: '103', beds: 2, groupId: 'g' },
      { roomId: 'r-106', name: '106', beds: 2, groupId: 'g' },
    ],
  };
  expect(conflictLines(problem, t)).toEqual(["Oda 105, 6 Aralık'ta Fatma Y. için dolu.", 'Boş odalar: Oda 103, Oda 106.']);
});

test('conflict date is the first clashing night', () => {
  const problem: Problem = { code: 'STAY_CONFLICT', conflicts: [{ ...conflict, checkIn: '2026-12-01', checkOut: '2026-12-07' }] };
  expect(conflictLines(problem, t, '2026-12-06')[0]).toBe("Oda 105, 6 Aralık'ta Fatma Y. için dolu.");
  expect(conflictLines(problem, t, '2026-11-28')[0]).toBe("Oda 105, 1 Aralık'ta Fatma Y. için dolu.");
});

test('conflict date uses the right locative suffix', () => {
  const problem: Problem = { code: 'STAY_CONFLICT', conflicts: [{ ...conflict, checkIn: '2026-11-30' }] };
  expect(conflictLines(problem, t)[0]).toBe("Oda 105, 30 Kasım'da Fatma Y. için dolu.");
});

test('no free rooms line when list is empty', () => {
  expect(conflictLines({ code: 'STAY_CONFLICT', conflicts: [conflict], freeRooms: [] }, t)).toEqual([
    "Oda 105, 6 Aralık'ta Fatma Y. için dolu.",
  ]);
  expect(conflictLines({ code: 'STAY_CONFLICT', conflicts: [conflict] }, t)).toHaveLength(1);
});

test('shortName keeps first name and initial', () => {
  expect(shortName('Fatma Yılmaz')).toBe('Fatma Y.');
  expect(shortName('Ali')).toBe('Ali');
  expect(shortName('Ayşe Nur  çelik')).toBe('Ayşe Ç.');
});

test('option held line shows holder and pension-time expiry', () => {
  const problem: Problem = {
    code: 'OPTION_HELD',
    options: [
      {
        roomId: 'r-1',
        roomName: '105',
        stayId: 's-9',
        guestName: 'Mustafa Uçar',
        optionExpiresAt: '2026-12-06T15:00:00Z',
      },
    ],
  };
  expect(optionHeldLines(problem, t, 'Europe/Istanbul')).toEqual(['Bu oda Mustafa Uçar için opsiyonlu (bitiş: 6 Ara 18:00).']);
});
