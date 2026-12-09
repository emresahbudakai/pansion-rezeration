import { fireEvent, render, screen } from '@testing-library/react-native';
import * as ReactNative from 'react-native';
import { Alert, BackHandler, StyleSheet } from 'react-native';

import '@/i18n';
import { dark, light } from '@/theme/colors';
import { hit } from '@/theme/tokens';

import { FormCancel } from './FormCancel';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack }),
  // The header is drawn by the navigator; here the header-left element is rendered in place.
  Stack: { Screen: ({ options }: { options: { headerLeft?: () => React.ReactNode } }) => options.headerLeft?.() ?? null },
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual('react').useEffect(effect, [effect]),
}));

let hardwareBack: (() => boolean | null | undefined) | null;
beforeEach(() => {
  jest.clearAllMocks();
  hardwareBack = null;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    hardwareBack = () => handler({} as Parameters<typeof handler>[0]);
    return { remove: () => (hardwareBack = null) };
  });
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

const confirm = () => {
  const buttons = (Alert.alert as jest.Mock).mock.calls[0][2] as { text: string; onPress?: () => void }[];
  buttons.find((b) => b.text === 'Çık')?.onPress?.();
};

describe.each(['light', 'dark'] as const)('%s scheme', (scheme) => {
  afterEach(() => jest.restoreAllMocks());
  test('Vazgeç is the quiet button: muted text, no fill, 44 dp', async () => {
    jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(scheme);
    await render(<FormCancel dirty={false} />);
    const button = screen.getByRole('button', { name: 'Vazgeç' });
    const flat = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as ReactNative.StyleProp<ReactNative.TextStyle>) ?? {};
    expect(flat(button).backgroundColor).toBeUndefined();
    expect(flat(button).minHeight).toBeGreaterThanOrEqual(hit.min);
    expect(flat(screen.getByText('Vazgeç')).color).toBe((scheme === 'dark' ? dark : light).textMuted);
  });
});

test('Vazgeç on an untouched form closes it right away', async () => {
  await render(<FormCancel dirty={false} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(Alert.alert).not.toHaveBeenCalled();
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test('Vazgeç with unsaved changes asks first and closes only when confirmed', async () => {
  await render(<FormCancel dirty />);
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(Alert.alert).toHaveBeenCalledWith('Değişiklikler kaydedilmeyecek', undefined, expect.any(Array));
  expect(mockBack).not.toHaveBeenCalled();
  confirm();
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test('Android back with unsaved changes asks the same; an untouched form leaves it to the system', async () => {
  const { rerender } = await render(<FormCancel dirty={false} />);
  expect(hardwareBack).toBeNull();
  await rerender(<FormCancel dirty />);
  expect(hardwareBack?.()).toBe(true);
  expect(Alert.alert).toHaveBeenCalledWith('Değişiklikler kaydedilmeyecek', undefined, expect.any(Array));
  confirm();
  expect(mockBack).toHaveBeenCalledTimes(1);
});
