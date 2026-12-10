import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/i18n';
import { ApiError } from '@/api/errors';

import DeleteAccount from '../../app/(app)/(tabs)/settings/delete-account';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack }) }));
const mockDelete = jest.fn();
const mockRefresh = jest.fn(async () => {});
const own = { pensionId: 'p-1', pensionName: 'Işık Pansiyon', role: 'OWNER' };
let mockMemberships: unknown[] = [];
jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ me: { memberships: mockMemberships }, deleteAccount: mockDelete, refreshMe: mockRefresh }),
}));

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity } } })}>
      <DeleteAccount />
    </QueryClientProvider>,
  );
const submit = () => screen.getByRole('button', { name: 'Hesabımı ve pansiyonu sil' });

beforeEach(() => {
  jest.clearAllMocks();
  mockDelete.mockResolvedValue(undefined);
  mockMemberships = [own, { pensionId: 'p-9', pensionName: 'Başka', role: 'EDITOR' }];
});

test('names only the owned pension and deletes after its name is typed', async () => {
  await show();
  expect(screen.getByText(/da silinir: Işık Pansiyon\./)).toBeOnTheScreen();
  expect(submit()).toBeDisabled();
  const field = screen.getByLabelText('Onaylamak için pansiyonun adını yazın');
  await fireEvent.changeText(field, 'Işık');
  expect(submit()).toBeDisabled();
  await fireEvent.changeText(field, ' ışık pansiyon ');
  expect(submit()).toBeEnabled();
  await fireEvent.press(submit());
  await waitFor(() => expect(mockDelete).toHaveBeenCalledWith(['p-1']));
});

test('with two owned pensions both names are needed', async () => {
  mockMemberships = [own, { pensionId: 'p-2', pensionName: 'Dere', role: 'OWNER' }];
  await show();
  await fireEvent.changeText(screen.getByLabelText('Onaylamak için yazın: Işık Pansiyon'), 'Işık Pansiyon');
  expect(submit()).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Onaylamak için yazın: Dere'), 'Dere');
  expect(submit()).toBeEnabled();
});

test('a refusal is shown and the pensions are read again', async () => {
  mockDelete.mockRejectedValue(new ApiError({ kind: 'http', status: 409, code: 'OWNED_PENSIONS_CHANGED' }));
  await show();
  await fireEvent.changeText(screen.getByLabelText('Onaylamak için pansiyonun adını yazın'), 'Işık Pansiyon');
  await fireEvent.press(submit());
  expect(await screen.findByText('Pansiyon bilgileriniz değişti. Kontrol edip tekrar deneyin.')).toBeOnTheScreen();
  expect(mockRefresh).toHaveBeenCalled();
});

test('Vazgeç goes back', async () => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(mockBack).toHaveBeenCalled();
});
