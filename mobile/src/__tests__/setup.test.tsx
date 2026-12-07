import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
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

async function renderSetup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  await render(
    <QueryClientProvider client={client}>
      <Setup />
    </QueryClientProvider>,
  );
}

async function fillRange(start: string, end: string) {
  await fireEvent.changeText(screen.getByLabelText('İlk oda numarası'), start);
  await fireEvent.changeText(screen.getByLabelText('Son oda numarası'), end);
}

async function reachReview() {
  await fillRange('101', '110');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Devam' })).toBeEnabled());
  await fireEvent.press(screen.getByRole('button', { name: 'Devam' }));
  await fireEvent.press(screen.getByRole('button', { name: '2 yataklı' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Evet' }));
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

test('hardware back on step 2 goes to step 1 without leaving the screen', async () => {
  await renderSetup();
  await fillRange('101', '110');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Devam' })).toBeEnabled());
  await fireEvent.press(screen.getByRole('button', { name: 'Devam' }));
  expect(screen.getByText('Bu odalar çoğunlukla kaç yataklı?')).toBeOnTheScreen();

  expect(await pressHardwareBack()).toBe(true);
  expect(screen.queryByText('Bu odalar çoğunlukla kaç yataklı?')).toBeNull();
  expect(screen.getByLabelText('İlk oda numarası').props.value).toBe('101');
  expect(screen.getByLabelText('Son oda numarası').props.value).toBe('110');
  expect(mockBack).not.toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
});

test('hardware back on the first step is left to the navigator (addGroup: back to settings)', async () => {
  mockParams = { mode: 'addGroup' };
  await renderSetup();
  expect(await pressHardwareBack()).toBe(false);
  expect(screen.getByLabelText('İlk oda numarası')).toBeOnTheScreen();
});

test('tiles appear while typing the range', async () => {
  await renderSetup();
  await fillRange('101', '103');
  expect(screen.getByText('Oda 101')).toBeOnTheScreen();
  expect(screen.getByText('Oda 102')).toBeOnTheScreen();
  expect(screen.getByText('Oda 103')).toBeOnTheScreen();
  expect(screen.queryByText('Oda 104')).toBeNull();
});

test('existing rooms are flagged before sending and block continuing', async () => {
  mockGet.mockResolvedValue(
    ok({ groups: [{ id: 'g', name: 'x', isDefault: true, sortOrder: 0, rooms: [{ id: 'r', name: '105', beds: 2, groupId: 'g', sortOrder: 0 }] }] }),
  );
  await renderSetup();
  await fillRange('101', '110');
  expect(await screen.findByText(/Bu odalar zaten var: 105/)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Devam' })).toBeDisabled();
});

test('serverClashShowsNames', async () => {
  mockPost.mockResolvedValue({
    error: { code: 'ROOM_NAME_TAKEN', names: ['105'] },
    response: { ok: false, status: 409 },
  });
  await renderSetup();
  await reachReview();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  expect(await screen.findByText(/zaten kullanılıyor: 105/)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeOnTheScreen();
});

test('offline save keeps the review step and can be retried', async () => {
  mockPost.mockRejectedValueOnce(networkError());
  mockPost.mockResolvedValueOnce(ok({ group: {}, rooms: [] }));
  await renderSetup();
  await reachReview();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  expect(await screen.findByText(/Sunucuya ulaşılamadı/)).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  expect(await screen.findByRole('button', { name: 'Kurulumu bitir' })).toBeOnTheScreen();
  expect(mockPost).toHaveBeenCalledTimes(2);
});

test('save sends the group request, then finish navigates to occupancy', async () => {
  mockPost.mockResolvedValue(ok({ group: {}, rooms: [] }));
  await renderSetup();
  await fireEvent.changeText(screen.getByLabelText('Grup adı (isteğe bağlı)'), '1. Kat');
  await reachReview();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  await fireEvent.press(await screen.findByRole('button', { name: 'Kurulumu bitir' }));
  expect(mockPost).toHaveBeenCalledTimes(1);
  expect(mockPost).toHaveBeenCalledWith('/api/pensions/{pid}/groups', {
    params: { path: { pid: 'p-1' } },
    body: { name: '1. Kat', rangeStart: 101, rangeEnd: 110, defaultBeds: 2, bedOverrides: {} },
  });
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/occupancy'));
});

test('addGroup mode returns to the previous screen when finished', async () => {
  mockParams = { mode: 'addGroup' };
  mockPost.mockResolvedValue(ok({ group: {}, rooms: [] }));
  await renderSetup();
  await reachReview();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Kurulumu bitir' }));
  expect(mockBack).toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
});

test('single room is posted with its name and beds', async () => {
  mockPost.mockResolvedValue(ok({ id: 'r' }));
  await renderSetup();
  await reachReview();
  mockPost.mockResolvedValueOnce(ok({ group: {}, rooms: [] }));
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Tek oda ekle' }));

  await fireEvent.changeText(screen.getByLabelText('Oda adı'), 'Bahçe evi');
  await fireEvent.press(screen.getByRole('button', { name: '3 yataklı' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Odayı kaydet' }));

  await waitFor(() =>
    expect(mockPost).toHaveBeenLastCalledWith('/api/pensions/{pid}/rooms', {
      params: { path: { pid: 'p-1' } },
      body: { name: 'Bahçe evi', beds: 3 },
    }),
  );
  expect(await screen.findByRole('button', { name: 'Kurulumu bitir' })).toBeOnTheScreen();
});

test('single-room-only pension: Tek oda ekle on the first step, then finish', async () => {
  mockPost.mockResolvedValue(ok({ id: 'r' }));
  await renderSetup();
  await fireEvent.press(screen.getByRole('button', { name: 'Tek oda ekle' }));
  await fireEvent.changeText(screen.getByLabelText('Oda adı'), 'Bahçe evi');
  await fireEvent.press(screen.getByRole('button', { name: '3 yataklı' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Odayı kaydet' }));

  await fireEvent.press(await screen.findByRole('button', { name: 'Kurulumu bitir' }));
  expect(mockPost).toHaveBeenCalledTimes(1);
  expect(mockPost).toHaveBeenCalledWith('/api/pensions/{pid}/rooms', {
    params: { path: { pid: 'p-1' } },
    body: { name: 'Bahçe evi', beds: 3 },
  });
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/occupancy'));
});

test('structure fetch failure shows the error, blocks Devam, and retry enables it', async () => {
  mockGet.mockRejectedValueOnce(networkError());
  await renderSetup();
  await fillRange('101', '103');
  expect(await screen.findByText(/Sunucuya ulaşılamadı/)).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Devam' })).toBeDisabled();

  await fireEvent.press(screen.getByRole('button', { name: 'Tekrar dene' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Devam' })).toBeEnabled());
  expect(screen.queryByText(/Sunucuya ulaşılamadı/)).toBeNull();
});

test('4+ picker drops the earlier bed count; Save sends the confirmed value, never 3', async () => {
  mockPost.mockResolvedValue(ok({ id: 'r' }));
  await renderSetup();
  await fireEvent.press(screen.getByRole('button', { name: 'Tek oda ekle' }));
  await fireEvent.changeText(screen.getByLabelText('Oda adı'), 'A3');
  await fireEvent.press(screen.getByRole('button', { name: '3 yataklı' }));
  expect(screen.getByRole('button', { name: 'Odayı kaydet' })).toBeEnabled();

  await fireEvent.press(screen.getByRole('button', { name: '4 ve üzeri' }));
  expect(screen.getByRole('button', { name: 'Odayı kaydet' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Artır' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Tamam' }));
  expect(screen.getByRole('button', { name: 'Odayı kaydet' })).toBeEnabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Odayı kaydet' }));

  await waitFor(() =>
    expect(mockPost).toHaveBeenCalledWith('/api/pensions/{pid}/rooms', {
      params: { path: { pid: 'p-1' } },
      body: { name: 'A3', beds: 5 },
    }),
  );
  expect(mockPost).toHaveBeenCalledTimes(1);
});
