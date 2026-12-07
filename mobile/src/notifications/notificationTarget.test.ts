import { notificationTarget } from './notificationTarget';

const memberships = [{ pensionId: 'A' }, { pensionId: 'B' }];

test('MORNING → today arrivals', () => {
  expect(notificationTarget({ type: 'MORNING', pensionId: 'A' }, memberships)).toEqual({
    pensionId: 'A',
    href: '/today?section=arrivals',
  });
});

test('EVENING and UNPAID → today departures', () => {
  for (const type of ['EVENING', 'UNPAID']) {
    expect(notificationTarget({ type, pensionId: 'A' }, memberships)).toEqual({
      pensionId: 'A',
      href: '/today?section=departures',
    });
  }
});

test('OPTION_EXPIRED → stay detail in the Bugün tab (expired options are listed there)', () => {
  expect(notificationTarget({ type: 'OPTION_EXPIRED', pensionId: 'A', stayId: 'S' }, memberships)).toEqual({
    pensionId: 'A',
    href: '/(today)/stays/S',
  });
});

test('other pension the user belongs to is returned for switching', () => {
  expect(notificationTarget({ type: 'MORNING', pensionId: 'B' }, memberships)?.pensionId).toBe('B');
});

test('pension the user left → null', () => {
  expect(notificationTarget({ type: 'MORNING', pensionId: 'C' }, memberships)).toBeNull();
});

test('unknown type or missing stayId → null', () => {
  expect(notificationTarget({ type: 'WHAT', pensionId: 'A' }, memberships)).toBeNull();
  expect(notificationTarget({ type: 'OPTION_EXPIRED', pensionId: 'A' }, memberships)).toBeNull();
});
