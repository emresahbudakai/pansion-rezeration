import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/i18n';
import { networkError } from '@/api/errors';

import Create from '../../app/onboarding/create';

const mockSession = { refreshMe: jest.fn(), selectPension: jest.fn() };
const mockReplace = jest.fn();
const mockPost = jest.fn();

jest.mock('@/session/SessionProvider', () => ({ useSession: () => mockSession }));
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));
jest.mock('@/api/client', () => ({ api: { POST: (...args: unknown[]) => mockPost(...args) } }));

beforeEach(() => {
  jest.clearAllMocks();
  mockSession.refreshMe.mockResolvedValue(undefined);
  mockSession.selectPension.mockResolvedValue(undefined);
});

test('create sends name, country and timezone, then goes to setup', async () => {
  mockPost.mockResolvedValue({ data: { id: 'p-1', name: 'Çamlık' }, response: { ok: true, status: 201 } });
  await render(<Create />);

  await fireEvent.changeText(screen.getByLabelText('Pansiyon adı'), 'Çamlık');
  await fireEvent.press(screen.getByRole('button', { name: 'Pansiyonu oluştur' }));

  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/setup'));
  expect(mockPost).toHaveBeenCalledWith('/api/pensions', {
    body: { name: 'Çamlık', countryCode: 'TR', timezone: 'Europe/Istanbul' },
  });
  expect(mockSession.selectPension).toHaveBeenCalledWith('p-1');
});

test('create keeps typed name when offline', async () => {
  mockPost.mockRejectedValue(networkError());
  await render(<Create />);

  await fireEvent.changeText(screen.getByLabelText('Pansiyon adı'), 'Çamlık');
  await fireEvent.press(screen.getByRole('button', { name: 'Pansiyonu oluştur' }));

  expect(await screen.findByText(/Sunucuya ulaşılamadı/)).toBeOnTheScreen();
  expect(screen.getByLabelText('Pansiyon adı').props.value).toBe('Çamlık');
  expect(mockReplace).not.toHaveBeenCalled();
});

test('retry after a failed follow-up does not create a second pension', async () => {
  mockPost.mockResolvedValue({ data: { id: 'p-1', name: 'Çamlık' }, response: { ok: true, status: 201 } });
  mockSession.refreshMe.mockRejectedValueOnce(networkError());
  await render(<Create />);

  await fireEvent.changeText(screen.getByLabelText('Pansiyon adı'), 'Çamlık');
  await fireEvent.press(screen.getByRole('button', { name: 'Pansiyonu oluştur' }));
  expect(await screen.findByText(/Sunucuya ulaşılamadı/)).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Pansiyonu oluştur' }));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/setup'));
  expect(mockPost).toHaveBeenCalledTimes(1);
  expect(mockSession.selectPension).toHaveBeenCalledWith('p-1');
});
