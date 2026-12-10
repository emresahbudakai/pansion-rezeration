import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import '@/i18n';
import { light } from '@/theme/colors';

import UpdateRequired from '../../app/update-required';
import { SessionProvider } from '@/session/SessionProvider';

const mockReplace = jest.fn();
const mockGet = jest.fn();

jest.mock('@react-native-community/netinfo', () =>
  jest.requireActual('@react-native-community/netinfo/jest/netinfo-mock'),
);
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.0.0' } } }));
jest.mock('@/auth/tokenStore', () => ({ tokenStore: { load: jest.fn().mockResolvedValue(null) } }));
jest.mock('@/auth/google', () => ({ googleIdToken: jest.fn(), googleSignOut: jest.fn() }));
jest.mock('@/api/client', () => ({
  api: { GET: (...a: unknown[]) => mockGet(...a) },
  setSessionExpiredHandler: jest.fn(),
  setPensionMissingHandler: jest.fn(),
}));

const config = (min: string) => ({ data: { minSupportedVersion: min }, response: { ok: true, status: 200 } });

beforeEach(() => jest.clearAllMocks());

function renderScreen() {
  return render(
    <SessionProvider>
      <UpdateRequired />
    </SessionProvider>,
  );
}

test('retry re-checks config and leaves when supported', async () => {
  mockGet.mockResolvedValueOnce(config('2.0.0')).mockResolvedValueOnce(config('1.0.0'));
  await renderScreen();
  await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1));
  await fireEvent.press(screen.getByRole('button', { name: 'Tekrar dene' }));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/'));
  expect(mockGet).toHaveBeenCalledTimes(2);
});

test('retry stays and shows an error when still unsupported or unreachable', async () => {
  mockGet
    .mockResolvedValueOnce(config('2.0.0'))
    .mockResolvedValueOnce(config('2.0.0'))
    .mockRejectedValueOnce(new Error('x'));
  await renderScreen();
  await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1));
  await fireEvent.press(screen.getByRole('button', { name: 'Tekrar dene' }));
  await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));
  expect(mockReplace).not.toHaveBeenCalled();
  expect(await screen.findByText('Bu sürüm hâlâ desteklenmiyor. Lütfen uygulamayı güncelleyin.')).toBeOnTheScreen();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Tekrar dene' })).toBeEnabled());
  await fireEvent.press(screen.getByRole('button', { name: 'Tekrar dene' }));
  expect(await screen.findByText(/Bir şeyler ters gitti/)).toBeOnTheScreen();
  expect(screen.queryByText(/hâlâ desteklenmiyor/)).toBeNull();
  expect(mockReplace).not.toHaveBeenCalled();
});

test('Tekrar dene is the same outlined retry as on every other screen', async () => {
  mockGet.mockResolvedValue(config('2.0.0'));
  await renderScreen();
  const retry = screen.getByRole('button', { name: 'Tekrar dene' });
  const look = StyleSheet.flatten(retry.props.style);
  expect(look.backgroundColor).toBeUndefined();
  expect(look.borderColor).toBe(light.primary);
  expect(look.alignSelf).toBe('stretch');
  await waitFor(() => expect(mockGet).toHaveBeenCalled());
});
