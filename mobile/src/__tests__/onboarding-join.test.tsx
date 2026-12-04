import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/i18n';
import { ApiError } from '@/api/errors';

import Join from '../../app/onboarding/join';

const mockSession = { refreshMe: jest.fn(), selectPension: jest.fn() };
const mockReplace = jest.fn();
const mockDismissAll = jest.fn();
const mockPost = jest.fn();

jest.mock('@/session/SessionProvider', () => ({ useSession: () => mockSession }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, dismissAll: mockDismissAll, canDismiss: () => true }),
}));
jest.mock('@/api/client', () => ({ api: { POST: (...args: unknown[]) => mockPost(...args) } }));

beforeEach(() => {
  jest.clearAllMocks();
  mockSession.refreshMe.mockResolvedValue(undefined);
  mockSession.selectPension.mockResolvedValue(undefined);
});

test('join normalizes the code, then goes to occupancy', async () => {
  mockPost.mockResolvedValue({
    data: { pensionId: 'p-2', pensionName: 'Çamlık', role: 'EDITOR' },
    response: { ok: true, status: 200 },
  });
  await render(<Join />);

  await fireEvent.changeText(screen.getByLabelText('Davet kodu'), 'ab3-k9x');
  await fireEvent.press(screen.getByRole('button', { name: 'Katıl' }));

  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/occupancy'));
  expect(mockPost).toHaveBeenCalledWith('/api/invites/accept', { body: { code: 'AB3K9X' } });
  expect(mockSession.selectPension).toHaveBeenCalledWith('p-2');
  expect(mockDismissAll).toHaveBeenCalledTimes(1);
  expect(mockDismissAll.mock.invocationCallOrder[0]).toBeLessThan(mockReplace.mock.invocationCallOrder[0]);
});

test('join shows TOO_MANY_ATTEMPTS message', async () => {
  mockPost.mockRejectedValue(new ApiError({ kind: 'http', status: 429, code: 'TOO_MANY_ATTEMPTS' }));
  await render(<Join />);

  await fireEvent.changeText(screen.getByLabelText('Davet kodu'), 'ABC123');
  await fireEvent.press(screen.getByRole('button', { name: 'Katıl' }));

  expect(await screen.findByText(/Çok fazla deneme yapıldı/)).toBeOnTheScreen();
  expect(mockReplace).not.toHaveBeenCalled();
});

test('retry after a failed follow-up does not accept the code again', async () => {
  mockPost.mockResolvedValue({
    data: { pensionId: 'p-2', pensionName: 'Çamlık', role: 'EDITOR' },
    response: { ok: true, status: 200 },
  });
  mockSession.refreshMe.mockRejectedValueOnce(new ApiError({ kind: 'network', code: 'NETWORK' }));
  await render(<Join />);

  await fireEvent.changeText(screen.getByLabelText('Davet kodu'), 'ABC123');
  await fireEvent.press(screen.getByRole('button', { name: 'Katıl' }));
  expect(await screen.findByText(/Sunucuya ulaşılamadı/)).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Katıl' }));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/occupancy'));
  expect(mockPost).toHaveBeenCalledTimes(1);
  expect(mockSession.selectPension).toHaveBeenCalledWith('p-2');
});

test('join shows a join-specific message for ALREADY_MEMBER', async () => {
  mockPost.mockRejectedValue(new ApiError({ kind: 'http', status: 409, code: 'ALREADY_MEMBER' }));
  await render(<Join />);

  await fireEvent.changeText(screen.getByLabelText('Davet kodu'), 'ABC123');
  await fireEvent.press(screen.getByRole('button', { name: 'Katıl' }));

  expect(await screen.findByText('Bu pansiyonun zaten üyesisiniz.')).toBeOnTheScreen();
});
