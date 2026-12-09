import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import * as ReactNative from 'react-native';
import { StyleSheet } from 'react-native';

import '@/i18n';
import { DialogProvider } from '@/ui/Dialog';
import { dark, light } from '@/theme/colors';

import Group from '../../app/(app)/(tabs)/settings/group/[gid]';
import Room from '../../app/(app)/(tabs)/settings/room/[rid]';
import Rooms from '../../app/(app)/(tabs)/settings/rooms';
import NewRoom from '../../app/(app)/settings/room/new';

const mockBack = jest.fn();
const mockPush = jest.fn();
const mockGet = jest.fn();
const mockPatch = jest.fn();
const mockPost = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ activePensionId: 'p-1' }),
  useCan: () => ({ edit: true, manage: true }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: mockPush }),
  useLocalSearchParams: () => ({ rid: 'r-1', gid: 'g-2', ...mockParams }),
  // The header is drawn by the navigator; here the form's header-left ("Vazgeç") is rendered in place.
  Stack: { Screen: ({ options }: { options: { headerLeft?: () => React.ReactNode } }) => options.headerLeft?.() ?? null },
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('@/api/client', () => ({
  api: {
    GET: (...args: unknown[]) => mockGet(...args),
    PATCH: (...args: unknown[]) => mockPatch(...args),
    POST: (...args: unknown[]) => mockPost(...args),
  },
}));

const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
const conflict = (body: unknown) => ({ error: body, response: { ok: false, status: 409 } });
const structure = {
  groups: [
    {
      id: 'g-1',
      name: 'Ana',
      isDefault: true,
      sortOrder: 0,
      rooms: [
        { id: 'r-1', name: '101', beds: 3, groupId: 'g-1', sortOrder: 0 },
        { id: 'r-2', name: '102', beds: 2, groupId: 'g-1', sortOrder: 1 },
        { id: 'r-legacy', name: '999', beds: 25, groupId: 'g-1', sortOrder: 2 },
      ],
    },
    { id: 'g-2', name: 'Bahçe', isDefault: false, sortOrder: 1, rooms: [{ id: 'r-3', name: '201', beds: 2, groupId: 'g-2', sortOrder: 0 }] },
  ],
};

function wrap(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  return (
    <QueryClientProvider client={client}>
      <DialogProvider>{node}</DialogProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockGet.mockResolvedValue(ok(structure));
  mockPatch.mockResolvedValue(ok({}));
  mockPost.mockResolvedValue(ok({}));
});

const stays = [{ stayId: 's-1', checkIn: '2026-12-20', guestCount: 3 }];

/** Room 101 has 3 beds: two presses on the minus button. */
async function setBedsTo1() {
  const beds = screen.getByLabelText('Yatak sayısı');
  expect(within(beds).getByText('3 kişilik')).toBeOnTheScreen();
  await fireEvent.press(within(beds).getByRole('button', { name: 'Azalt' }));
  await fireEvent.press(within(beds).getByRole('button', { name: 'Azalt' }));
}

test('legacy room above the beds maximum: untouched sends nothing, first minus clamps to 20', async () => {
  mockParams = { rid: 'r-legacy' };
  await render(wrap(<Room />));
  await screen.findByLabelText('Oda adı / numarası');
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeDisabled();
  const beds = screen.getByLabelText('Yatak sayısı');
  expect(within(beds).getByText('25 kişilik')).toBeOnTheScreen();
  await fireEvent.press(within(beds).getByRole('button', { name: 'Azalt' }));
  expect(within(beds).getByText('20 kişilik')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(mockPatch).toHaveBeenCalledTimes(1));
  expect(mockPatch.mock.calls[0][1].body).toEqual({ beds: 20 });
});

test('lower beds asks confirmation and resends with confirm', async () => {
  mockPatch.mockResolvedValueOnce(conflict({ code: 'BEDS_BELOW_GUEST_COUNT', stays }));
  await render(wrap(<Room />));
  await screen.findByLabelText('Oda adı / numarası');
  await setBedsTo1();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));

  expect(await screen.findByText('20.12.2026 · 3 kişi')).toBeOnTheScreen();
  expect(mockPatch).toHaveBeenCalledTimes(1);
  expect(mockPatch.mock.calls[0][1].body).toEqual({ beds: 1 });

  await fireEvent.press(screen.getByRole('button', { name: 'Yine de kaydet' }));
  await waitFor(() => expect(mockPatch).toHaveBeenCalledTimes(2));
  expect(mockPatch.mock.calls[1][1].params.query).toEqual({ confirm: true });
  expect(mockPatch.mock.calls[1][1].body).toEqual({ beds: 1 });
  await waitFor(() => expect(mockBack).toHaveBeenCalled());
});

test('editing after a beds warning drops the confirm button', async () => {
  mockPatch.mockResolvedValueOnce(conflict({ code: 'BEDS_BELOW_GUEST_COUNT', stays }));
  await render(wrap(<Room />));
  await screen.findByLabelText('Oda adı / numarası');
  await setBedsTo1();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  expect(await screen.findByRole('button', { name: 'Yine de kaydet' })).toBeOnTheScreen();

  await fireEvent.press(within(screen.getByLabelText('Yatak sayısı')).getByRole('button', { name: 'Artır' }));
  expect(screen.queryByRole('button', { name: 'Yine de kaydet' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(mockPatch).toHaveBeenCalledTimes(2));
  expect(mockPatch.mock.calls[1][1].params.query).toEqual({ confirm: false });
});

/** Presses Arşivle and confirms the dialog. */
async function archiveConfirmed() {
  await fireEvent.press(screen.getByRole('button', { name: 'Arşivle' }));
  await fireEvent.press(within(screen.getByTestId('dialog')).getByRole('button', { name: 'Arşivle' }));
}

test('archive asks for confirmation before archiving', async () => {
  await render(wrap(<Room />));
  await screen.findByLabelText('Oda adı / numarası');
  await fireEvent.press(screen.getByRole('button', { name: 'Arşivle' }));
  const dialog = within(screen.getByTestId('dialog'));
  expect(dialog.getByText('Oda arşivlensin mi?')).toBeOnTheScreen();
  expect(mockPost).not.toHaveBeenCalled();

  // Cancel does nothing; the destructive button archives.
  await fireEvent.press(dialog.getByRole('button', { name: 'Vazgeç' }));
  expect(screen.queryByTestId('dialog')).toBeNull();
  expect(mockPost).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Arşivle' }));
  await fireEvent.press(within(screen.getByTestId('dialog')).getByRole('button', { name: 'Arşivle' }));
  await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1));
  expect(mockPost.mock.calls[0][0]).toBe('/api/pensions/{pid}/rooms/{rid}/archive');
  expect(mockPost.mock.calls[0][1].params.path).toEqual({ pid: 'p-1', rid: 'r-1' });
});

test('archive blocked shows future stays', async () => {
  mockPost.mockResolvedValueOnce(conflict({ code: 'ROOM_HAS_FUTURE_STAYS', stays }));
  await render(wrap(<Room />));
  await screen.findByLabelText('Oda adı / numarası');
  await archiveConfirmed();
  expect(await screen.findByText('20.12.2026 · 3 kişi')).toBeOnTheScreen();
  expect(screen.getByLabelText('Oda adı / numarası')).toBeOnTheScreen();
  expect(mockBack).not.toHaveBeenCalled();
});

test('archive success offers undo that unarchives', async () => {
  await render(wrap(<Room />));
  await screen.findByLabelText('Oda adı / numarası');
  await archiveConfirmed();
  expect(await screen.findByText('Oda arşivlendi.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Geri al' }));
  await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(2));
  expect(mockPost.mock.calls[1][0]).toBe('/api/pensions/{pid}/rooms/{rid}/unarchive');
});

test('failed structure load shows retry, not a missing room', async () => {
  mockGet.mockResolvedValueOnce({ error: { code: 'INTERNAL_ERROR' }, response: { ok: false, status: 500 } });
  await render(wrap(<Room />));
  expect(await screen.findByRole('button', { name: 'Tekrar dene' })).toBeOnTheScreen();
  expect(screen.queryByText('Oda bulunamadı.')).toBeNull();
});

test('rooms list: every kat has a header with rename and add-room; kat can move', async () => {
  await render(wrap(<Rooms />));
  expect(await screen.findByText('Oda 101')).toBeOnTheScreen();
  expect(screen.getByText('Varsayılan kat')).toBeOnTheScreen();
  expect(screen.getByText('Bahçe')).toBeOnTheScreen();
  expect(screen.getAllByRole('button', { name: 'Bu kata oda ekle' })).toHaveLength(2);
  expect(screen.getAllByRole('button', { name: 'Adı düzenle' })).toHaveLength(1);

  await fireEvent.press(screen.getByRole('button', { name: 'Bahçe yukarı' }));
  await waitFor(() => expect(mockPatch).toHaveBeenCalledTimes(2));
  const bodies = mockPatch.mock.calls.map((c) => [c[1].params.path.gid, c[1].body]);
  expect(bodies).toEqual(expect.arrayContaining([['g-2', { sortOrder: 0 }], ['g-1', { sortOrder: 1 }]]));
});

test('rooms list: Adı düzenle opens the kat, Bu kata oda ekle opens a new room with that kat', async () => {
  await render(wrap(<Rooms />));
  await screen.findByText('Oda 101');
  await fireEvent.press(screen.getByRole('button', { name: 'Adı düzenle' }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings/group/[gid]', params: { gid: 'g-2' } });
  await fireEvent.press(screen.getAllByRole('button', { name: 'Bu kata oda ekle' })[1]);
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/settings/room/new', params: { groupId: 'g-2' } });
});

test('new room: the kat from the route is preselected and saved', async () => {
  mockParams = { groupId: 'g-2' };
  await render(wrap(<NewRoom />));
  await fireEvent.changeText(screen.getByLabelText('Oda adı / numarası'), '202');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1));
  expect(mockPost.mock.calls[0][1].body).toEqual({ name: '202', beds: 2, groupId: 'g-2' });
});

test('add group goes to the setup screen in addGroup mode', async () => {
  await render(wrap(<Rooms />));
  await screen.findByText('Oda 101');
  await fireEvent.press(screen.getByRole('button', { name: 'Kat ekle' }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/setup', params: { mode: 'addGroup' } });
});

test('group rename: a preset chip saves that name', async () => {
  await render(wrap(<Group />));
  expect(await screen.findByRole('radio', { name: 'Bahçe', checked: true })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('radio', { name: '2. Kat' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(mockPatch).toHaveBeenCalledTimes(1));
  expect(mockPatch.mock.calls[0][1].body).toEqual({ name: '2. Kat' });
  await waitFor(() => expect(mockBack).toHaveBeenCalled());
});

test('group rename: Diğer is normalized and may not match another group', async () => {
  await render(wrap(<Group />));
  await fireEvent.press(await screen.findByRole('radio', { name: 'Diğer' }));
  await fireEvent.changeText(screen.getByLabelText('Kat adı'), 'ana');
  expect(screen.getByText('Bu adla bir kat zaten var.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Kaydet' })).toBeDisabled();

  await fireEvent.changeText(screen.getByLabelText('Kat adı'), '  bahçe   evi ');
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() => expect(mockPatch).toHaveBeenCalledTimes(1));
  expect(mockPatch.mock.calls[0][1].body).toEqual({ name: 'Bahçe Evi' });
});

test('new room: Vazgeç closes an untouched form, and asks first once a name is typed', async () => {
  await render(wrap(<NewRoom />));
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(screen.queryByText('Değişiklikler kaydedilmeyecek')).toBeNull();
  expect(mockBack).toHaveBeenCalledTimes(1);

  await fireEvent.changeText(screen.getByLabelText('Oda adı / numarası'), '301');
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(screen.getByText('Değişiklikler kaydedilmeyecek')).toBeOnTheScreen();
  expect(mockBack).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Düzenlemeye devam et' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Geri' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Çık' }));
  await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(2));
});

// --- Plan 9 redesign: one save button, one look ---
const inBar = () => within(screen.getByTestId('action-bar'));
const textColor = (name: string) => StyleSheet.flatten(within(screen.getByRole('button', { name })).getByText(name).props.style).color;

test('room form: save sits in the action bar, archive is a danger button, kat choice is a radio group', async () => {
  await render(wrap(<Room />));
  await screen.findByLabelText('Oda adı / numarası');
  expect(inBar().getByRole('button', { name: 'Kaydet' })).toBeOnTheScreen();
  expect(textColor('Arşivle')).toBe(light.danger);
  expect(screen.getByRole('radio', { name: 'Ana', checked: true })).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: 'Bahçe', checked: false })).toBeOnTheScreen();
});

test('new room: save sits in the action bar and the kat choice is a radio group', async () => {
  await render(wrap(<NewRoom />));
  await screen.findByLabelText('Oda adı / numarası');
  expect(inBar().getByRole('button', { name: 'Kaydet' })).toBeOnTheScreen();
  expect(await screen.findByRole('radio', { name: 'Ana', checked: true })).toBeOnTheScreen();
});

test('group rename: save sits in the action bar', async () => {
  await render(wrap(<Group />));
  await screen.findByRole('radio', { name: 'Diğer' });
  expect(inBar().getByRole('button', { name: 'Kaydet' })).toBeOnTheScreen();
});

test('rooms list: "Bu kata oda ekle" is a secondary button with a plus icon, rows have a chevron', async () => {
  await render(wrap(<Rooms />));
  await screen.findByText('Oda 101');
  const add = screen.getAllByRole('button', { name: 'Bu kata oda ekle' })[0];
  expect(within(add).getByTestId('icon-add')).toBeOnTheScreen();
  expect(textColor('Kat ekle')).toBe(light.primary);
  expect(within(screen.getByRole('button', { name: /Oda 101/ })).getByTestId('icon-chevron-forward')).toBeOnTheScreen();
});

test('beds-below stay list is in the body, not the action bar; only the buttons stay in the bar', async () => {
  mockPatch.mockResolvedValueOnce(conflict({ code: 'BEDS_BELOW_GUEST_COUNT', stays }));
  await render(wrap(<Room />));
  await screen.findByLabelText('Oda adı / numarası');
  await setBedsTo1();
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  const line = await screen.findByText('20.12.2026 · 3 kişi');
  expect(inBar().queryByText('20.12.2026 · 3 kişi')).toBeNull();
  expect(line).toBeOnTheScreen();
  expect(inBar().getByRole('button', { name: 'Yine de kaydet' })).toBeOnTheScreen();
  expect(inBar().getByRole('button', { name: 'Kaydet' })).toBeOnTheScreen();
});

test('dark scheme: archive uses the dark danger colour', async () => {
  jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue('dark');
  await render(wrap(<Room />));
  await screen.findByLabelText('Oda adı / numarası');
  expect(textColor('Arşivle')).toBe(dark.danger);
  jest.restoreAllMocks();
});
