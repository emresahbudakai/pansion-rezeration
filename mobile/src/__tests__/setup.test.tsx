import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import '@/i18n';
import { networkError } from '@/api/errors';

import Setup from '../../app/setup/index';

const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockPost = jest.fn();
const mockGet = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('@/session/SessionProvider', () => ({ useSession: () => ({ activePensionId: 'p-1' }) }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, back: mockBack }),
  useLocalSearchParams: () => mockParams,
  // Focus is not simulated: the screen counts as focused while it is mounted.
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual('react').useEffect(effect, [effect]),
}));

type BackListener = Parameters<typeof BackHandler.addEventListener>[1];
let backListeners: BackListener[] = [];

/** Android hardware back: the newest listener runs first, like BackHandler does. Returns whether it was handled. */
async function pressHardwareBack(): Promise<boolean> {
  let handled = false;
  await act(async () => {
    handled = backListeners[backListeners.length - 1]?.({ type: 'hardwareBackPress', timeStamp: 0 }) === true;
  });
  return handled;
}
jest.mock('@/api/client', () => ({
  api: {
    GET: (...args: unknown[]) => mockGet(...args),
    POST: (...args: unknown[]) => mockPost(...args),
  },
}));

const ok = (data: unknown) => ({ data, response: { ok: true, status: 201 } });
const structureWith = (groupName: string, roomName: string) =>
  ok({
    groups: [
      { id: 'g', name: groupName, isDefault: false, sortOrder: 1, rooms: [{ id: 'r', name: roomName, beds: 2, groupId: 'g', sortOrder: 0 }] },
    ],
  });

async function renderSetup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  await render(
    <QueryClientProvider client={client}>
      <Setup />
    </QueryClientProvider>,
  );
}

async function pickPreset(name: string) {
  await waitFor(() => expect(screen.getByRole('radio', { name })).toBeEnabled());
  await fireEvent.press(screen.getByRole('radio', { name }));
}

/** 1. Kat, rooms 101..110, then Devam to the beds step. */
async function reachBeds() {
  await pickPreset('1. Kat');
  await fireEvent.changeText(screen.getByLabelText('İlk oda numarası'), '101');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Devam' })).toBeEnabled());
  await fireEvent.press(screen.getByRole('button', { name: 'Devam' }));
  expect(screen.getByText('Odalar kaç kişilik?')).toBeOnTheScreen();
  expect(screen.getByText(/Hepsi 2 kişilik olarak başlar./)).toBeOnTheScreen();
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockGet.mockResolvedValue(ok({ groups: [] }));
  backListeners = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, listener) => {
    backListeners.push(listener);
    return {
      remove: () => {
        backListeners = backListeners.filter((l) => l !== listener);
      },
    } as ReturnType<typeof BackHandler.addEventListener>;
  });
});

test('one floor end to end: preset, first number, room count, one different room, save, finish', async () => {
  mockPost.mockResolvedValue(ok({ group: {}, rooms: [] }));
  await renderSetup();
  await pickPreset('2. Kat');

  await fireEvent.changeText(screen.getByLabelText('İlk oda numarası'), '201');
  expect(screen.getByText('201 – 210')).toBeOnTheScreen();
  await fireEvent.press(within(screen.getByLabelText('Oda sayısı')).getByRole('button', { name: 'Artır' }));
  expect(screen.getByText('201 – 211')).toBeOnTheScreen();
  for (let i = 0; i < 10; i++) await fireEvent.press(within(screen.getByLabelText('Oda sayısı')).getByRole('button', { name: 'Azalt' }));
  expect(screen.getByText('201')).toBeOnTheScreen();
  expect(screen.queryByText('201 – 201')).toBeNull();
  for (let i = 0; i < 10; i++) await fireEvent.press(within(screen.getByLabelText('Oda sayısı')).getByRole('button', { name: 'Artır' }));
  expect(screen.getByText('201 – 211')).toBeOnTheScreen();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Devam' })).toBeEnabled());
  await fireEvent.press(screen.getByRole('button', { name: 'Devam' }));

  expect(screen.getByText('Oda 201')).toBeOnTheScreen();
  expect(screen.getByText('Oda 211')).toBeOnTheScreen();
  const room211 = screen.getByLabelText('Oda 211 yatak sayısı');
  for (let i = 0; i < 3; i++) await fireEvent.press(within(room211).getByRole('button', { name: 'Artır' }));
  expect(within(room211).getByText('5 kişilik')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  await fireEvent.press(await screen.findByRole('button', { name: 'Bitir' }));
  expect(mockPost).toHaveBeenCalledTimes(1);
  expect(mockPost).toHaveBeenCalledWith('/api/pensions/{pid}/groups', {
    params: { path: { pid: 'p-1' } },
    body: { name: '2. Kat', rangeStart: 201, rangeEnd: 211, defaultBeds: 2, bedOverrides: { '211': 5 } },
  });
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/occupancy'));
});

test('presets already used by a group are hidden; Diğer normalizes the typed name', async () => {
  mockGet.mockResolvedValue(structureWith('1. Kat', '101'));
  mockPost.mockResolvedValue(ok({ group: {}, rooms: [] }));
  await renderSetup();
  await pickPreset('Diğer');
  expect(screen.queryByRole('radio', { name: '1. Kat' })).toBeNull();
  expect(screen.getByRole('radio', { name: 'Zemin Kat' })).toBeOnTheScreen();

  await fireEvent.changeText(screen.getByLabelText('Kat adı'), '1.kat');
  expect(screen.getByText('Bu adla bir kat zaten var.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Devam' })).toBeDisabled();

  await fireEvent.changeText(screen.getByLabelText('Kat adı'), 'bahçe evi');
  await fireEvent.press(screen.getByRole('button', { name: 'Devam' }));
  expect(screen.getByText('Bahçe Evi')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('İlk oda numarası'), '1');
  await fireEvent.press(screen.getByRole('button', { name: 'Devam' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1));
  expect(mockPost.mock.calls[0][1].body).toMatchObject({ name: 'Bahçe Evi', rangeStart: 1, rangeEnd: 10 });
});

test('hardware back on the range step goes to the group step without leaving the screen', async () => {
  await renderSetup();
  await pickPreset('1. Kat');
  await fireEvent.changeText(screen.getByLabelText('İlk oda numarası'), '101');

  expect(await pressHardwareBack()).toBe(true);
  expect(screen.queryByLabelText('İlk oda numarası')).toBeNull();
  expect(screen.getByRole('radio', { name: 'Diğer' })).toBeOnTheScreen();
  expect(mockBack).not.toHaveBeenCalled();

  await pickPreset('1. Kat');
  expect(screen.getByLabelText('İlk oda numarası').props.value).toBe('101');
});

test('hardware back on the first step is left to the navigator (addGroup: back to settings)', async () => {
  mockParams = { mode: 'addGroup' };
  await renderSetup();
  expect(await pressHardwareBack()).toBe(false);
  expect(screen.getByRole('radio', { name: 'Diğer' })).toBeOnTheScreen();
});

test('a first number with a leading zero shows the invalid range error', async () => {
  await renderSetup();
  await pickPreset('1. Kat');
  await fireEvent.changeText(screen.getByLabelText('İlk oda numarası'), '0101');
  expect(screen.getByText(/Oda numarası geçersiz/)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Devam' })).toBeDisabled();
});

test('existing rooms are flagged with their labels and block continuing', async () => {
  mockGet.mockResolvedValue(structureWith('', '105'));
  await renderSetup();
  await pickPreset('1. Kat');
  await fireEvent.changeText(screen.getByLabelText('İlk oda numarası'), '101');
  expect(await screen.findByText('Bu odalar zaten var: Oda 105')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Devam' })).toBeDisabled();
});

test('server clash shows the labelled names and keeps Kaydet', async () => {
  mockPost.mockResolvedValue({
    error: { code: 'ROOM_NAME_TAKEN', names: ['105'] },
    response: { ok: false, status: 409 },
  });
  await renderSetup();
  await reachBeds();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  expect(await screen.findByText('Bu oda adları zaten kullanılıyor: Oda 105')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeOnTheScreen();
});

test('offline save keeps the beds step and can be retried', async () => {
  mockPost.mockRejectedValueOnce(networkError());
  mockPost.mockResolvedValueOnce(ok({ group: {}, rooms: [] }));
  await renderSetup();
  await reachBeds();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  expect(await screen.findByText(/Sunucuya ulaşılamadı/)).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  expect(await screen.findByRole('button', { name: 'Bitir' })).toBeOnTheScreen();
  expect(mockPost).toHaveBeenCalledTimes(2);
});

test('addGroup mode returns to the previous screen when finished', async () => {
  mockParams = { mode: 'addGroup' };
  mockPost.mockResolvedValue(ok({ group: {}, rooms: [] }));
  await renderSetup();
  await reachBeds();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Bitir' }));
  expect(mockBack).toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
});

test('Başka kat ekle starts again and hides the floor just saved', async () => {
  mockPost.mockResolvedValue(ok({ group: {}, rooms: [] }));
  await renderSetup();
  await reachBeds();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Başka kat ekle' }));
  expect(screen.getByRole('radio', { name: '2. Kat' })).toBeOnTheScreen();
  expect(screen.queryByRole('radio', { name: '1. Kat' })).toBeNull();
});

test('single room after a floor is posted with its name and beds', async () => {
  mockPost.mockResolvedValue(ok({ group: {}, rooms: [] }));
  await renderSetup();
  await reachBeds();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Tek oda ekle' }));

  mockPost.mockResolvedValue(ok({ id: 'r' }));
  await fireEvent.changeText(screen.getByLabelText('Oda adı'), 'Bahçe evi');
  await fireEvent.press(within(screen.getByLabelText('Kaç kişilik?')).getByRole('button', { name: 'Artır' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Odayı kaydet' }));

  await waitFor(() =>
    expect(mockPost).toHaveBeenLastCalledWith('/api/pensions/{pid}/rooms', {
      params: { path: { pid: 'p-1' } },
      body: { name: 'Bahçe evi', beds: 3 },
    }),
  );
  expect(await screen.findByRole('button', { name: 'Bitir' })).toBeOnTheScreen();
});

test('single-room-only pension: Tek oda ekle on the first step, then finish', async () => {
  mockPost.mockResolvedValue(ok({ id: 'r' }));
  await renderSetup();
  await fireEvent.press(screen.getByRole('button', { name: 'Tek oda ekle' }));
  await fireEvent.changeText(screen.getByLabelText('Oda adı'), 'Bahçe evi');
  await fireEvent.press(screen.getByRole('button', { name: 'Odayı kaydet' }));

  await fireEvent.press(await screen.findByRole('button', { name: 'Bitir' }));
  expect(mockPost).toHaveBeenCalledTimes(1);
  expect(mockPost).toHaveBeenCalledWith('/api/pensions/{pid}/rooms', {
    params: { path: { pid: 'p-1' } },
    body: { name: 'Bahçe evi', beds: 2 },
  });
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/occupancy'));
});

test('a single room with a taken name cannot be saved', async () => {
  mockGet.mockResolvedValue(structureWith('', 'Bahçe evi'));
  await renderSetup();
  await waitFor(() => expect(screen.getByRole('radio', { name: '1. Kat' })).toBeEnabled());
  await fireEvent.press(screen.getByRole('button', { name: 'Tek oda ekle' }));
  await fireEvent.changeText(screen.getByLabelText('Oda adı'), 'bahçe evi');
  expect(screen.getByText('Bu oda adı zaten var.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Odayı kaydet' })).toBeDisabled();
});

test('structure fetch failure shows the error, blocks the presets, and retry enables them', async () => {
  mockGet.mockRejectedValueOnce(networkError());
  await renderSetup();
  expect(await screen.findByText(/Sunucuya ulaşılamadı/)).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: '1. Kat' })).toBeDisabled();
  // The error and its retry sit in the content; the bar keeps only its buttons.
  const bar = screen.getByTestId('action-bar');
  expect(within(bar).queryByText(/Sunucuya ulaşılamadı/)).toBeNull();
  expect(within(bar).queryByRole('button', { name: 'Tekrar dene' })).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Tekrar dene' }));
  await waitFor(() => expect(screen.getByRole('radio', { name: '1. Kat' })).toBeEnabled());
  expect(screen.queryByText(/Sunucuya ulaşılamadı/)).toBeNull();
});
