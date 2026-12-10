import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import * as ReactNative from 'react-native';
import { ScrollView, StyleSheet } from 'react-native';

import '@/i18n';
import { addDays, formatDay, todayIn } from '@/stays/dates';
import { dark, light } from '@/theme/colors';

import Occupancy from '../../app/(app)/(tabs)/(occupancy)/occupancy';

const mockPush = jest.fn();
const mockGet = jest.fn();
const mockViewGet = jest.fn();
const mockViewSet = jest.fn();
let mockEdit = true;

jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ activePensionId: 'p-1' }),
  useCan: () => ({ edit: mockEdit, manage: mockEdit }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('@/api/client', () => ({ api: { GET: (...args: unknown[]) => mockGet(...args) } }));
jest.mock('@/stays/occupancyView', () => ({
  occupancyView: { get: () => mockViewGet(), set: (v: string) => mockViewSet(v) },
}));

const TZ = 'Europe/Istanbul';
const ok = (data: unknown) => ({ data, response: { ok: true, status: 200 } });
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
      ],
    },
    { id: 'g-2', name: 'Bahçe', isDefault: false, sortOrder: 1, rooms: [{ id: 'r-3', name: '201', beds: 2, groupId: 'g-2', sortOrder: 0 }] },
  ],
};

const today = () => todayIn(TZ);
const stays = () => [
  {
    stayId: 'S1',
    bookingId: 'B1',
    roomId: 'r-1',
    checkIn: addDays(today(), 1),
    checkOut: addDays(today(), 3),
    status: 'CONFIRMED',
    guestName: 'Fatma Yılmaz',
    guestCount: 2,
    paymentReceived: false,
  },
];

function occupancyFroms(): string[] {
  return mockGet.mock.calls
    .filter((c) => c[0] === '/api/pensions/{pid}/occupancy')
    .map((c) => c[1].params.query.from);
}

function wrap(node: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return <QueryClientProvider client={client}>{node}</QueryClientProvider>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockEdit = true;
  mockViewGet.mockResolvedValue('table');
  mockViewSet.mockResolvedValue(undefined);
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}') return ok({ id: 'p-1', name: 'Pansiyon', timezone: TZ });
    if (path === '/api/pensions/{pid}/structure') return ok(structure);
    return ok({ from: today(), to: addDays(today(), 7), stays: stays() });
  });
});

test('shows groups, rooms and bars for the week', async () => {
  await render(wrap(<Occupancy />));
  expect(await screen.findByText('Bahçe')).toBeOnTheScreen();
  expect(screen.queryByText('Ana')).toBeNull();
  expect(screen.getByText('Oda 101')).toBeOnTheScreen();
  expect(screen.getByText('Oda 102')).toBeOnTheScreen();
  expect(screen.getByText('Oda 201')).toBeOnTheScreen();
  const bar = screen.getByLabelText(/^Oda 101, Fatma Yılmaz, .+, Bekleniyor$/);
  expect(bar).toBeOnTheScreen();
  // Two nights: room for the full name only. Whether the guest paid is not shown here (the evening notification says it).
  expect(within(bar).getByText('Fatma Yılmaz')).toBeOnTheScreen();
  expect(screen.queryByText(/₺/)).toBeNull();
  expect(screen.getByLabelText(`${formatDay(today())}, Bugün`)).toBeOnTheScreen();
});

test('a cell covered by a stay is not reachable as an empty cell', async () => {
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  const covered = addDays(today(), 1);
  expect(screen.queryByLabelText(new RegExp(`^Oda 101, ${formatDay(covered)}, boş`))).toBeNull();
  expect(screen.getByLabelText(new RegExp(`^Oda 101, ${formatDay(today())}, boş`))).toBeOnTheScreen();
});

test('viewer empty cells do not offer a new booking', async () => {
  mockEdit = false;
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  expect(screen.queryByLabelText(/Yeni rezervasyon için dokunun/)).toBeNull();
  expect(screen.getAllByLabelText(/^Oda 201, .*, boş$/).length).toBeGreaterThan(0);
});

test('taps are ignored while the next week is loading', async () => {
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  mockGet.mockImplementation(async (path: string, opts: { params: { query?: { from: string } } }) => {
    if (path === '/api/pensions/{pid}/occupancy') return new Promise(() => {});
    if (path === '/api/pensions/{pid}') return ok({ id: 'p-1', name: 'Pansiyon', timezone: TZ });
    return ok(structure);
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Sonraki 30 gün' }));
  await waitFor(() => expect(occupancyFroms()).toContain(addDays(today(), 30)));
  await fireEvent.press(screen.getAllByLabelText(/^Oda 201, .*, boş/)[0]);
  expect(mockPush).not.toHaveBeenCalled();
});

test('loads 30 days; next requests from + 30', async () => {
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  const query = mockGet.mock.calls.find((c) => c[0] === '/api/pensions/{pid}/occupancy')?.[1].params.query;
  expect(query).toEqual({ from: today(), days: 30 });
  expect(screen.getByLabelText(formatDay(addDays(today(), 29)))).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Sonraki 30 gün' }));
  await waitFor(() => expect(occupancyFroms()).toContain(addDays(today(), 30)));
});

test('today button returns to today', async () => {
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  const title = (from: string) => `${formatDay(from)} – ${formatDay(addDays(from, 29))}`;
  expect(screen.getByRole('header', { name: title(today()) })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Sonraki 30 gün' }));
  await waitFor(() => expect(screen.getByRole('header', { name: title(addDays(today(), 30)) })).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Bugün' }));
  await waitFor(() => expect(screen.getByRole('header', { name: title(today()) })).toBeOnTheScreen());
  expect(await screen.findByLabelText(/^Oda 101, Fatma Yılmaz/)).toBeOnTheScreen();
});

function rowsOf(prefix: string) {
  return screen.getAllByTestId(new RegExp(`^${prefix}-`)).map((v) => ({
    key: String(v.props.testID).slice(prefix.length + 1),
    height: StyleSheet.flatten(v.props.style).height,
  }));
}

test('the fixed room column and the body have the same rows with the same heights', async () => {
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  const column = rowsOf('grid-col');
  expect(column.map((r) => r.key)).toEqual(['room-r-1', 'room-r-2', 'group-g-2', 'room-r-3']);
  expect(rowsOf('grid-body')).toEqual(column);
  expect(column[2].height).not.toBe(column[0].height);
  // The kat band spans the column and the body in the same colour.
  const colBand = StyleSheet.flatten(screen.getByTestId('grid-col-group-g-2').props.style);
  const bodyBand = StyleSheet.flatten(screen.getByTestId('grid-body-group-g-2').props.style);
  expect(bodyBand.backgroundColor).toBe(colBand.backgroundColor);
  // The date header starts where the room column ends, and day columns match the body's: same size constants.
  const corner = StyleSheet.flatten(screen.getByTestId('grid-corner').props.style);
  const column0 = StyleSheet.flatten(screen.getByTestId('grid-col').props.style);
  expect(corner.width).toBe(column0.width);
  const head = StyleSheet.flatten(screen.getByLabelText(`${formatDay(today())}, Bugün`).props.style);
  const cell = StyleSheet.flatten(
    screen.getByLabelText(new RegExp(`^Oda 101, ${formatDay(today())}, boş`)).props.style,
  );
  expect(head.width).toBe(cell.width);
});

test('an empty kat and an empty pension render without crashing', async () => {
  const shape: { groups: unknown[] } = {
    groups: [{ id: 'g-9', name: 'Çatı', isDefault: false, sortOrder: 0, rooms: [] }],
  };
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}') return ok({ id: 'p-1', name: 'Pansiyon', timezone: TZ });
    if (path === '/api/pensions/{pid}/structure') return ok(shape);
    return ok({ from: today(), to: addDays(today(), 30), stays: [] });
  });
  const first = await render(wrap(<Occupancy />));
  expect(await screen.findByText('Çatı')).toBeOnTheScreen();
  expect(rowsOf('grid-body')).toEqual(rowsOf('grid-col'));
  await first.unmount();

  shape.groups = [];
  await render(wrap(<Occupancy />));
  expect(await screen.findByLabelText(`${formatDay(today())}, Bugün`)).toBeOnTheScreen();
  expect(screen.queryAllByTestId(/^grid-col-/)).toEqual([]);
});

test('scrolling the body moves the date header; Bugün scrolls back to the start', async () => {
  const scrollTo = ScrollView.prototype.scrollTo as jest.Mock;
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  scrollTo.mockClear();
  await fireEvent.scroll(screen.getByTestId('grid-hscroll'), {
    nativeEvent: { contentOffset: { x: 300, y: 0 } },
  });
  expect(scrollTo).toHaveBeenCalledWith({ x: 300, animated: false });
  scrollTo.mockClear();
  await fireEvent.press(screen.getByRole('button', { name: 'Bugün' }));
  expect(scrollTo).toHaveBeenCalledWith({ x: 0, animated: false });
  expect(scrollTo).not.toHaveBeenCalledWith(expect.objectContaining({ x: 300 }));
});

test('tapping a bar opens the stay', async () => {
  await render(wrap(<Occupancy />));
  await fireEvent.press(await screen.findByLabelText(/^Oda 101, Fatma Yılmaz/));
  expect(mockPush).toHaveBeenCalledWith('/stays/S1');
});

test('tapping an empty cell opens the new booking form with room and day', async () => {
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  const day = today();
  const label = new RegExp(`^Oda 201, .*, boş`);
  const cells = screen.getAllByLabelText(label);
  await fireEvent.press(cells[0]);
  expect(mockPush).toHaveBeenCalledWith(`/stays/new?roomId=r-3&checkIn=${day}`);
});

test('viewerEmptyCellDoesNothing', async () => {
  mockEdit = false;
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  const cells = screen.getAllByLabelText(/^Oda 201, .*, boş/);
  await fireEvent.press(cells[0]);
  expect(mockPush).not.toHaveBeenCalled();
});

test('a tap before the stored view arrives wins over it', async () => {
  let resolveView: (v: string) => void = () => {};
  mockViewGet.mockReturnValue(new Promise((r) => (resolveView = r)));
  await render(wrap(<Occupancy />));
  await fireEvent.press(screen.getByRole('tab', { name: 'Ara' }));
  expect(await screen.findByLabelText('Kişi sayısı')).toBeOnTheScreen();
  await act(async () => {
    resolveView('table');
  });
  expect(screen.getByLabelText('Kişi sayısı')).toBeOnTheScreen();
  expect(screen.queryByText('Bahçe')).toBeNull();
});

test('remembers the last view', async () => {
  mockViewGet.mockResolvedValue('search');
  await render(wrap(<Occupancy />));
  expect(await screen.findByLabelText('Kişi sayısı')).toBeOnTheScreen();
  expect(screen.queryByText('Bahçe')).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: 'Tablo' }));
  expect(mockViewSet).toHaveBeenCalledWith('table');
  expect(await screen.findByText('Bahçe')).toBeOnTheScreen();
});

test('a kat band shows the whole kat name across the screen, outside the scrolling days', async () => {
  const name = 'Bahçe tarafı üst kat';
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}') return ok({ id: 'p-1', name: 'Pansiyon', timezone: TZ });
    if (path === '/api/pensions/{pid}/structure') return ok({ groups: [{ ...structure.groups[1], name }] });
    return ok({ from: today(), to: addDays(today(), 30), stays: [] });
  });
  await render(wrap(<Occupancy />));
  const title = await screen.findByRole('header', { name });
  const column = StyleSheet.flatten(screen.getByTestId('grid-col').props.style);
  // Not squeezed into the 80 dp room column: the title is as wide as the grid row (column + five days).
  expect(StyleSheet.flatten(title.props.style).width).toBeGreaterThan(column.width * 4);
  // It lives in the fixed column, so it does not move when the days scroll sideways.
  expect(within(screen.getByTestId('grid-col')).getByText(name)).toBeOnTheScreen();
  expect(within(screen.getByTestId('grid-hscroll')).queryByText(name)).toBeNull();
});

test('today is marked with BUGÜN in its header, filled with the primary colour', async () => {
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  const head = screen.getByLabelText(`${formatDay(today())}, Bugün`);
  expect(within(head).getByText('BUGÜN')).toHaveStyle({ color: light.onPrimary });
  expect(StyleSheet.flatten(head.props.style).backgroundColor).toBe(light.primary);
  const cell = screen.getByLabelText(new RegExp(`^Oda 101, ${formatDay(today())}, boş`));
  expect(StyleSheet.flatten(cell.props.style).backgroundColor).toBe(light.primarySoft);
});

describe('legend', () => {
  const legendLabels = () =>
    within(screen.getByTestId('grid-legend'))
      .getAllByText(/\p{L}/u)
      .map((node) => node.props.children);
  const withStays = (list: unknown[]) =>
    mockGet.mockImplementation(async (path: string) => {
      if (path === '/api/pensions/{pid}') return ok({ id: 'p-1', name: 'Pansiyon', timezone: TZ });
      if (path === '/api/pensions/{pid}/structure') return ok(structure);
      return ok({ from: today(), to: addDays(today(), 30), stays: list });
    });

  test('Çıktı is listed only while past days are shown', async () => {
    await render(wrap(<Occupancy />));
    await screen.findByText('Bahçe');
    expect(legendLabels()).toEqual(['Bekleniyor', 'Geldi', 'Opsiyonlu', 'Geliş günü geçti']);
    await fireEvent.press(screen.getByRole('button', { name: 'Önceki 30 gün' }));
    await waitFor(() => expect(legendLabels()).toContain('Çıktı'));
  });

  test('an option is drawn like its bar: same fill, edge, stripes and symbol', async () => {
    withStays([{ ...stays()[0], status: 'OPTION', optionExpiresAt: '2099-01-01T00:00:00Z' }]);
    await render(wrap(<Occupancy />));
    const bar = await screen.findByLabelText(/^Oda 101, Fatma Yılmaz, .+, Opsiyonlu$/);
    const swatch = screen.getByTestId('legend-option', { includeHiddenElements: true });
    const look = (node: typeof bar) => {
      const { backgroundColor, borderColor, borderWidth, borderStyle } = StyleSheet.flatten(node.props.style);
      return { backgroundColor, borderColor, borderWidth, borderStyle };
    };
    expect(look(swatch)).toEqual(look(bar));
    for (const node of [bar, swatch]) {
      expect(within(node).getByTestId('stripes', { includeHiddenElements: true })).toBeTruthy();
      expect(within(node).getByText('◷', { includeHiddenElements: true })).toBeTruthy();
    }
  });

  test('an expired option on screen gets its own line', async () => {
    withStays([{ ...stays()[0], status: 'OPTION', optionExpiresAt: '2020-01-01T00:00:00Z' }]);
    await render(wrap(<Occupancy />));
    await screen.findByText('Bahçe');
    expect(legendLabels()).toContain('Opsiyon süresi doldu');
  });
});

test('an editor gets the new booking Fab, a viewer does not', async () => {
  const first = await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  await fireEvent.press(screen.getByRole('button', { name: 'Yeni rezervasyon' }));
  expect(mockPush).toHaveBeenCalledWith('/stays/new');
  await first.unmount();

  mockEdit = false;
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  expect(screen.queryByRole('button', { name: 'Yeni rezervasyon' })).toBeNull();
});

describe('dark scheme', () => {
  // useColorScheme is already a jest.fn (react-native preset): restoreAllMocks would not undo the return value.
  const scheme = ReactNative.useColorScheme as jest.Mock;
  const original = scheme.getMockImplementation();
  beforeEach(() => scheme.mockReturnValue('dark'));
  afterEach(() => scheme.mockImplementation(original));

  test('bars, today and the band use the dark palette', async () => {
    await render(wrap(<Occupancy />));
    await screen.findByText('Bahçe');
    const bar = screen.getByLabelText(/^Oda 101, Fatma Yılmaz/);
    expect(StyleSheet.flatten(bar.props.style).backgroundColor).toBe(dark.status.confirmed.fill);
    expect(within(bar).getByText('Fatma Yılmaz')).toHaveStyle({ color: dark.status.confirmed.onFill });
    const head = screen.getByLabelText(`${formatDay(today())}, Bugün`);
    expect(StyleSheet.flatten(head.props.style).backgroundColor).toBe(dark.primary);
    expect(StyleSheet.flatten(screen.getByTestId('grid-col-group-g-2').props.style).backgroundColor).toBe(dark.surfaceAlt);
  });
});

test('a checked-out stay is an outline: transparent, dashed edge, muted text', async () => {
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}') return ok({ id: 'p-1', name: 'Pansiyon', timezone: TZ });
    if (path === '/api/pensions/{pid}/structure') return ok(structure);
    const out = { ...stays()[0], checkIn: today(), checkOut: addDays(today(), 1), status: 'CHECKED_OUT', paymentReceived: true };
    return ok({ from: today(), to: addDays(today(), 30), stays: [out] });
  });
  await render(wrap(<Occupancy />));
  const bar = await screen.findByLabelText(/^Oda 101, Fatma Yılmaz, .+, Çıktı$/);
  expect(StyleSheet.flatten(bar.props.style)).toMatchObject({ backgroundColor: 'transparent', borderStyle: 'dashed' });
  expect(within(bar).getByText('FY')).toHaveStyle({ color: light.textMuted });
});

test('a long kat name wraps and both halves of its band grow to the measured title', async () => {
  const name = 'Bahçe tarafı üst kat, deniz gören odalar'; // 40 characters, the backend maximum
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}') return ok({ id: 'p-1', name: 'Pansiyon', timezone: TZ });
    if (path === '/api/pensions/{pid}/structure') return ok({ groups: [{ ...structure.groups[1], name }] });
    return ok({ from: today(), to: addDays(today(), 30), stays: [] });
  });
  await render(wrap(<Occupancy />));
  const title = await screen.findByRole('header', { name });
  expect(title.props.numberOfLines).toBeUndefined();
  const height = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style).height;
  const before = height('grid-col-group-g-2');
  // Two wrapped lines at a large font: the band follows the text, the body band follows the column.
  await fireEvent(title, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 300, height: before + 40 } } });
  expect(height('grid-col-group-g-2')).toBeGreaterThan(before + 40);
  expect(height('grid-body-group-g-2')).toBe(height('grid-col-group-g-2'));
});

describe('one-night bars', () => {
  const oneNight = () => [{ ...stays()[0], checkIn: today(), checkOut: addDays(today(), 1) }];
  beforeEach(() => {
    mockGet.mockImplementation(async (path: string) => {
      if (path === '/api/pensions/{pid}') return ok({ id: 'p-1', name: 'Pansiyon', timezone: TZ });
      if (path === '/api/pensions/{pid}/structure') return ok(structure);
      return ok({ from: today(), to: addDays(today(), 30), stays: oneNight() });
    });
  });
  afterEach(() => jest.restoreAllMocks());

  test('at a large font the initials win: no status icon', async () => {
    jest.spyOn(ReactNative.PixelRatio, 'getFontScale').mockReturnValue(2);
    await render(wrap(<Occupancy />));
    const bar = await screen.findByLabelText(/^Oda 101, Fatma Yılmaz/);
    expect(within(bar).getByText('FY')).toBeOnTheScreen();
    expect(within(bar).queryByText('○')).toBeNull();
  });

  test('at the normal font the icon stays', async () => {
    jest.spyOn(ReactNative.PixelRatio, 'getFontScale').mockReturnValue(1);
    await render(wrap(<Occupancy />));
    const bar = await screen.findByLabelText(/^Oda 101, Fatma Yılmaz/);
    expect(within(bar).getByText('○')).toBeOnTheScreen();
  });
});

test('a late stored "search" view resets a shifted table window', async () => {
  let resolveView: (v: string) => void = () => {};
  mockViewGet.mockReturnValue(new Promise((r) => (resolveView = r)));
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  const title = (from: string) => `${formatDay(from)} – ${formatDay(addDays(from, 29))}`;
  await fireEvent.press(screen.getByRole('button', { name: 'Sonraki 30 gün' }));
  await waitFor(() => expect(screen.getByRole('header', { name: title(addDays(today(), 30)) })).toBeOnTheScreen());
  await act(async () => {
    resolveView('search');
  });
  expect(await screen.findByLabelText('Kişi sayısı')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('tab', { name: 'Tablo' }));
  await waitFor(() => expect(screen.getByRole('header', { name: title(today()) })).toBeOnTheScreen());
});

test('the search view scrolls as a whole page, the table keeps its own scrolling', async () => {
  await render(wrap(<Occupancy />));
  await screen.findByText('Bahçe');
  expect(screen.queryByTestId('screen-scroll')).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: 'Ara' }));
  expect(screen.getByTestId('screen-scroll')).toBeOnTheScreen();
});

test('the bar counts every night of a stay that runs past the window', async () => {
  mockGet.mockImplementation(async (path: string) => {
    if (path === '/api/pensions/{pid}') return ok({ id: 'p-1', name: 'Pansiyon', timezone: TZ });
    if (path === '/api/pensions/{pid}/structure') return ok(structure);
    return ok({ from: today(), to: addDays(today(), 30), stays: [{ ...stays()[0], checkIn: addDays(today(), -2), checkOut: addDays(today(), 5) }] });
  });
  await render(wrap(<Occupancy />));
  expect(await screen.findByText('Fatma Yılmaz : 7 gece')).toBeOnTheScreen();
});
