import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';

import '@/i18n';
import { DialogProvider } from '@/ui/Dialog';

import Onboarding from '../../app/onboarding/index';

const mockSignOut = jest.fn();
const mockDeleteAccount = jest.fn();

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({
    me: { id: 'u-1', name: 'Ayşe', memberships: [] },
    signOut: () => mockSignOut(),
    deleteAccount: (...a: unknown[]) => mockDeleteAccount(...a),
    refreshMe: jest.fn().mockResolvedValue(undefined),
  }),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

beforeEach(async () => {
  mockSignOut.mockReset().mockResolvedValue(undefined);
  mockDeleteAccount.mockReset().mockResolvedValue(undefined);
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity } } });
  await render(
    <QueryClientProvider client={client}>
      <DialogProvider>
        <Onboarding />
      </DialogProvider>
    </QueryClientProvider>,
  );
});

test('someone without a pension can sign out', async () => {
  await fireEvent.press(screen.getByRole('button', { name: 'Çıkış yap' }));
  await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1));
});

test('signing out also works offline', async () => {
  onlineManager.setOnline(false);
  try {
    await fireEvent.press(screen.getByRole('button', { name: 'Çıkış yap' }));
    await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1));
  } finally {
    onlineManager.setOnline(true);
  }
});

test('someone without a pension can delete the account; the question does not mention a pension', async () => {
  await fireEvent.press(screen.getByRole('button', { name: 'Hesabımı sil' }));
  const dialog = within(screen.getByTestId('dialog'));
  expect(dialog.getByText('Adınız, e-postanız ve girişiniz hemen silinir. Bu işlem geri alınamaz.')).toBeOnTheScreen();
  expect(mockDeleteAccount).not.toHaveBeenCalled();
  await fireEvent.press(dialog.getByRole('button', { name: 'Hesabımı sil' }));
  await waitFor(() => expect(mockDeleteAccount).toHaveBeenCalledWith([]));
});
