import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import '@/i18n';
import { structureQueryKey } from '@/setup/structure';

import ArchivedRooms from '../../app/(app)/(tabs)/settings/archived-rooms';
import Rooms from '../../app/(app)/(tabs)/settings/rooms';

const mockPush = jest.fn();
const mockGet = jest.fn();
const mockPost = jest.fn();
let mockManage = true;

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ activePensionId: 'p-1' }),
  useCan: () => ({ edit: true, manage: mockManage }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: mockPush }),
}));
jest.mock('@/api/client', () => ({
  api: {
    GET: (...args: unknown[]) => mockGet(...args),
    POST: (...args: unknown[]) => mockPost(...args),
  },
}));

const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
const conflict = (body: unknown) => ({ error: body, response: { ok: false, status: 409 } });

const pension = { id: 'p-1', name: 'Deneme', timezone: 'Europe/Istanbul' };
// 21:30 UTC on the 5th is already the 6th in Istanbul (UTC+3).
const archivedRooms = [
  { id: 'r-1', name: '101', beds: 3, groupId: 'g-1', archivedAt: '2026-12-05T21:30:00Z' },
  { id: 'r-2', name: '102', beds: 2, groupId: 'g-1', archivedAt: '2026-11-20T10:00:00Z' },
];
const structure = { groups: [{ id: 'g-1', name: 'Ana', isDefault: true, sortOrder: 0, rooms: [] }] };

let archived: unknown[];
beforeEach(() => {
  jest.clearAllMocks();
  mockManage = true;
  archived = archivedRooms;
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}/rooms/archived') return ok(archived);
    if (path === '/api/pensions/{pid}') return ok(pension);
    return ok(structure);
  });
  mockPost.mockResolvedValue(ok({}));
});

async function setup(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: Infinity } } });
  const spy = jest.spyOn(client, 'invalidateQueries');
  await render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
  return { client, spy };
}

test('lists archived rooms', async () => {
  await setup(<ArchivedRooms />);
  expect(await screen.findByText('Oda 101')).toBeOnTheScreen();
  expect(screen.getByText('3 kişilik · Arşivlendi: 06.12.2026')).toBeOnTheScreen();
  expect(screen.getByText('Oda 102')).toBeOnTheScreen();
  expect(screen.getByText('2 kişilik · Arşivlendi: 20.11.2026')).toBeOnTheScreen();
});

test('empty list shows the empty message', async () => {
  archived = [];
  await setup(<ArchivedRooms />);
  expect(await screen.findByText('Arşivlenmiş oda yok.')).toBeOnTheScreen();
});

test('unarchive refreshes list and structure', async () => {
  const { spy } = await setup(<ArchivedRooms />);
  await screen.findByText('Oda 101');
  archived = [archivedRooms[1]];
  await fireEvent.press(screen.getByRole('button', { name: 'Oda 101 geri aç' }));

  await waitFor(() => expect(mockPost).toHaveBeenCalledTimes(1));
  expect(mockPost.mock.calls[0][0]).toBe('/api/pensions/{pid}/rooms/{rid}/unarchive');
  expect(mockPost.mock.calls[0][1].params.path).toEqual({ pid: 'p-1', rid: 'r-1' });
  await waitFor(() => expect(screen.queryByText('Oda 101')).toBeNull());
  expect(screen.getByText('Oda 102')).toBeOnTheScreen();
  expect(spy).toHaveBeenCalledWith({ queryKey: structureQueryKey('p-1') });
  // A cached room search offers the restored room again.
  expect(spy).toHaveBeenCalledWith({ queryKey: ['availability', 'p-1'] });
});

test('name taken shows message', async () => {
  mockPost.mockResolvedValueOnce(conflict({ code: 'ROOM_NAME_TAKEN', names: ['101'] }));
  await setup(<ArchivedRooms />);
  await screen.findByText('Oda 101');
  await fireEvent.press(screen.getByRole('button', { name: 'Oda 101 geri aç' }));
  expect(await screen.findByText('Bu oda adları zaten kullanılıyor: Oda 101')).toBeOnTheScreen();
  expect(screen.getByText('Oda 101')).toBeOnTheScreen();
});

test('owner sees the archived rooms row and it opens the screen', async () => {
  await setup(<Rooms />);
  await screen.findByText('Henüz oda yok.');
  await fireEvent.press(screen.getByRole('button', { name: 'Arşivlenmiş odalar' }));
  expect(mockPush).toHaveBeenCalledWith('/settings/archived-rooms');
});

test('editor does not see archived rooms row', async () => {
  mockManage = false;
  await setup(<Rooms />);
  await screen.findByText('Henüz oda yok.');
  expect(screen.queryByText('Arşivlenmiş odalar')).toBeNull();
});
