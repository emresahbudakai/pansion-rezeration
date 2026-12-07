import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';

import '@/i18n';

import { NightsPicker } from './NightsPicker';
import { Stepper } from './Stepper';
import { TimeField } from './TimeField';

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
    expect(screen.getByRole('button', { name: '5', selected: true })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '3' }));
    expect(onChange).toHaveBeenCalledWith(3);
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
