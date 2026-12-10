import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Keyboard, Platform, StyleSheet, Text } from 'react-native';

import '@/i18n';
import { hit } from '@/theme/tokens';

import { DismissKeyboard } from './Screen';
import { NightsPicker } from './NightsPicker';
import { Stepper } from './Stepper';
import { pickerDateToTime, timeToPickerDate, TimeField } from './TimeField';

describe('Stepper', () => {
  test('plus raises the value by one', async () => {
    const onChange = jest.fn();
    await render(<Stepper value={2} min={1} max={5} onChange={onChange} label="Kişi" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Artır' }));
    expect(onChange).toHaveBeenCalledWith(3);
  });

  test('plus is disabled at max and minus at min', async () => {
    const { rerender } = await render(<Stepper value={5} min={1} max={5} onChange={jest.fn()} label="Kişi" />);
    expect(screen.getByRole('button', { name: 'Artır' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Azalt' })).toBeEnabled();
    await rerender(<Stepper value={1} min={1} max={5} onChange={jest.fn()} label="Kişi" />);
    expect(screen.getByRole('button', { name: 'Azalt' })).toBeDisabled();
  });

  test('each button has at least a 48 dp touch area, in both layouts', async () => {
    for (const compact of [false, true]) {
      const { unmount } = await render(<Stepper value={2} min={1} max={5} onChange={jest.fn()} label="Kişi" compact={compact} />);
      for (const name of ['Azalt', 'Artır']) {
        const style = StyleSheet.flatten(screen.getByRole('button', { name }).props.style);
        expect(style.width).toBeGreaterThanOrEqual(hit.min);
        expect(style.height).toBeGreaterThanOrEqual(hit.min);
      }
      await unmount();
    }
  });

  test('its buttons are the shared IconButton with the remove / add icons', async () => {
    await render(<Stepper value={2} min={1} max={5} onChange={jest.fn()} label="Kişi" />);
    expect(within(screen.getByRole('button', { name: 'Azalt' })).getByTestId('icon-remove')).toBeOnTheScreen();
    expect(within(screen.getByRole('button', { name: 'Artır' })).getByTestId('icon-add')).toBeOnTheScreen();
  });

  test('accessibility actions increment and decrement', async () => {
    const onChange = jest.fn();
    await render(<Stepper value={2} min={1} max={5} onChange={onChange} label="Kişi" />);
    const adjustable = screen.getByRole('adjustable');
    await fireEvent(adjustable, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    await fireEvent(adjustable, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(onChange).toHaveBeenNthCalledWith(1, 3);
    expect(onChange).toHaveBeenNthCalledWith(2, 1);
  });
});

describe('NightsPicker', () => {
  test('a chip selects that many nights and the checkout line follows', async () => {
    const onChange = jest.fn();
    await render(<NightsPicker checkIn="2026-12-07" nights={5} onChange={onChange} max={30} />);
    expect(screen.getByText(/12 Aralık/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '5 gece', selected: true })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '3 gece' }));
    expect(onChange).toHaveBeenCalledWith(3);
  });
});

describe('NightsPicker chips', () => {
  test('the chips show bare numbers and share one row', async () => {
    await render(<NightsPicker checkIn="2026-12-07" nights={2} onChange={jest.fn()} max={30} />);
    const chip = screen.getByRole('button', { name: '10 gece' });
    expect(within(screen.getByRole('button', { name: '1 gece' })).getByText('1')).toBeOnTheScreen();
    expect(StyleSheet.flatten(chip.props.style).flex).toBe(1);
    expect(StyleSheet.flatten(chip.parent?.props.style).flexWrap).toBeUndefined();
  });

  test('shows the 10 chip only when max allows it', async () => {
    const { rerender } = await render(<NightsPicker checkIn="2026-12-07" nights={1} onChange={jest.fn()} max={30} />);
    expect(screen.getByRole('button', { name: '10 gece' })).toBeOnTheScreen();
    await rerender(<NightsPicker checkIn="2026-12-07" nights={1} onChange={jest.fn()} max={9} />);
    expect(screen.queryByRole('button', { name: '10 gece' })).toBeNull();
  });
});

describe('time picker date', () => {
  test('uses today with the given local hour and minute', () => {
    const now = new Date();
    const d = timeToPickerDate('08:30');
    expect([d.getFullYear(), d.getMonth(), d.getDate()]).toEqual([now.getFullYear(), now.getMonth(), now.getDate()]);
    expect([d.getHours(), d.getMinutes()]).toEqual([8, 30]);
  });

  test('round trips', () => {
    for (const t of ['00:00', '08:00', '23:59']) expect(pickerDateToTime(timeToPickerDate(t))).toBe(t);
  });
});

describe('TimeField', () => {
  const originalOs = Platform.OS;
  afterEach(() => {
    Platform.OS = originalOs;
    jest.restoreAllMocks();
  });

  test('shows the value', async () => {
    await render(<TimeField label="Giriş saati" value="08:00" onChange={jest.fn()} />);
    expect(screen.getByText('08:00')).toBeOnTheScreen();
  });

  test('on Android opens the native time picker in 24-hour mode and reports HH:mm', async () => {
    Platform.OS = 'android';
    const open = jest.spyOn(DateTimePickerAndroid, 'open').mockImplementation(() => {});
    const onChange = jest.fn();
    await render(<TimeField label="Giriş saati" value="08:00" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Giriş saati: 08:00' }));
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ mode: 'time', is24Hour: true }));
    open.mock.calls[0][0].onValueChange?.({} as never, new Date(2026, 0, 1, 9, 5));
    expect(onChange).toHaveBeenCalledWith('09:05');
  });
});

describe('DismissKeyboard', () => {
  test('pressing it closes the keyboard', async () => {
    const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
    await render(
      <DismissKeyboard>
        <Text testID="inner" />
      </DismissKeyboard>,
    );
    await fireEvent.press(screen.getByTestId('inner'));
    expect(dismiss).toHaveBeenCalled();
    dismiss.mockRestore();
  });
});
