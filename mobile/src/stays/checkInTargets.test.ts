import { checkInTargets } from './checkInTargets';

const today = '2026-12-07';

describe('checkInTargets', () => {
  it('keeps confirmed and option rooms that have begun, skips tomorrow and cancelled', () => {
    const rooms = [
      { stayId: 'S1', roomName: '101', status: 'CONFIRMED' as const, checkIn: today },
      { stayId: 'S2', roomName: '102', status: 'OPTION' as const, checkIn: '2026-12-06' },
      { stayId: 'S3', roomName: '103', status: 'CONFIRMED' as const, checkIn: '2026-12-08' },
      { stayId: 'S4', roomName: '104', status: 'CANCELLED' as const, checkIn: today },
      { stayId: 'S5', roomName: '105', status: 'CHECKED_IN' as const, checkIn: today },
    ];
    expect(checkInTargets(rooms, today)).toEqual([
      { stayId: 'S1', roomName: '101' },
      { stayId: 'S2', roomName: '102' },
    ]);
  });
});
