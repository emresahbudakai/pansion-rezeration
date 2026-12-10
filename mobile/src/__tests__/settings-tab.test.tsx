import { render, screen } from '@testing-library/react-native';

import '@/i18n';

import Settings from '../../app/(app)/(tabs)/settings/index';

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({
    me: { id: 'u-1', name: 'Ali', memberships: [] },
    activeMembership: { pensionId: 'p-1', pensionName: 'Köy Pansiyon', role: 'OWNER' },
  }),
  useCan: () => ({ edit: true, manage: true }),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

test('sign out is not on the main settings page: it is under Kişisel', async () => {
  await render(<Settings />);
  expect(screen.queryByRole('button', { name: 'Çıkış yap' })).toBeNull();
});

test('the theme choice is not on the main settings page', async () => {
  await render(<Settings />);
  expect(screen.queryByText('Görünüm')).toBeNull();
});
