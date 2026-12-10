import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import SignIn from '../../app/sign-in';

const mockSession = {
  signInWithGoogle: jest.fn(),
  signInDev: jest.fn(),
  restoreAccount: jest.fn(),
  dismissPendingDeletion: jest.fn(),
  pendingDeletion: null as unknown,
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

describe('account held for deletion', () => {
  beforeEach(() => {
    mockSession.pendingDeletion = { purgeAfter: '2027-01-09T12:00:00Z', pensionNames: ['Köy Pansiyonu'], idToken: 't' };
  });
  afterEach(() => {
    mockSession.pendingDeletion = null;
  });
  const show = () =>
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } })}>
        <SignIn />
      </QueryClientProvider>,
    );

  test('says when it goes and offers to keep it', async () => {
    mockSession.restoreAccount.mockResolvedValue(undefined);
    await show();
    expect(screen.getByText('Köy Pansiyonu 9 Ocak 2027 Cumartesi günü kalıcı olarak silinecek.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Google ile giriş yap' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Silmekten vazgeç' }));
    await waitFor(() => expect(mockSession.restoreAccount).toHaveBeenCalled());
  });

  test('Çıkış yap goes back to the sign-in form', async () => {
    await show();
    await fireEvent.press(screen.getByRole('button', { name: 'Çıkış yap' }));
    expect(mockSession.dismissPendingDeletion).toHaveBeenCalled();
  });
});
