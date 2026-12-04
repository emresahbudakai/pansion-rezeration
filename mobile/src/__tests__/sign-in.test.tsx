import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/i18n';

import SignIn from '../../app/sign-in';

const mockSession = {
  signInWithGoogle: jest.fn(),
  signInDev: jest.fn(),
};

jest.mock('@/session/SessionProvider', () => ({ useSession: () => mockSession }));

beforeEach(() => {
  jest.clearAllMocks();
  mockSession.signInDev.mockResolvedValue(undefined);
});

test('dev login form is shown in __DEV__ and calls devLogin', async () => {
  await render(<SignIn />);

  await fireEvent.changeText(screen.getByLabelText('E-posta'), 'test@example.com');
  await fireEvent.press(screen.getByRole('button', { name: 'Test girişi' }));

  await waitFor(() => expect(mockSession.signInDev).toHaveBeenCalledWith('test@example.com'));
});

test('google button in Expo Go shows unavailable message', async () => {
  const { GoogleUnavailableError } = jest.requireActual('@/auth/google');
  mockSession.signInWithGoogle.mockRejectedValue(new GoogleUnavailableError());

  await render(<SignIn />);
  await fireEvent.press(screen.getByRole('button', { name: 'Google ile giriş yap' }));

  expect(await screen.findByText(/Expo Go/)).toBeOnTheScreen();
});
