import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { Appearance } from 'react-native';

import '@/i18n';

import Settings from '../../app/(app)/(tabs)/settings/index';

const mockSignOut = jest.fn();

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({
    me: { id: 'u-1', name: 'Ali', memberships: [] },
    activeMembership: { pensionId: 'p-1', pensionName: 'Köy Pansiyon', role: 'OWNER' },
    signOut: (...a: unknown[]) => mockSignOut(...a),
  }),
  useCan: () => ({ edit: true, manage: true }),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

beforeEach(() => jest.clearAllMocks());

test('sign out on the settings tab is busy while running, so a second tap does not sign out twice', async () => {
  let finish!: () => void;
  mockSignOut.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
  await render(<Settings />);
  // Not awaited: the press only settles once sign-out finishes.
  const first = fireEvent.press(screen.getByRole('button', { name: 'Çıkış yap' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Çıkış yap' })).toBeDisabled());
  await fireEvent.press(screen.getByRole('button', { name: 'Çıkış yap' }));
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  finish();
  await first;
});

test('Görünüm: choosing Koyu applies and saves the theme', async () => {
  const setScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});
  await render(<Settings />);
  await fireEvent.press(screen.getByRole('tab', { name: 'Koyu' }));
  expect(setScheme).toHaveBeenCalledWith('dark');
  expect(screen.getByRole('tab', { name: 'Koyu' })).toBeSelected();
  setScheme.mockRestore();
});
