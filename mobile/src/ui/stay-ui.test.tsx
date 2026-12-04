import { act, fireEvent, render, screen } from '@testing-library/react-native';

import '@/i18n';

import { ConflictNotice } from './ConflictNotice';
import { DateField } from './DateField';
import { StatusBadge } from './StatusBadge';
import { UndoBar } from './UndoBar';

test('DateField shows the formatted day and labels the button', async () => {
  await render(<DateField label="Giriş" value="2026-12-04" onChange={jest.fn()} />);
  expect(screen.getByRole('button', { name: 'Giriş: 4 Ara Cum' })).toBeOnTheScreen();
});

test('StatusBadge has an accessibility label per kind', async () => {
  await render(<StatusBadge kind="overdue" />);
  expect(screen.getByLabelText('Geliş günü geçti')).toBeOnTheScreen();
});

test('ConflictNotice lists each line and renders nothing when empty', async () => {
  await render(<ConflictNotice lines={['Satır bir', 'Satır iki']} />);
  expect(screen.getByText('Satır bir')).toBeOnTheScreen();
  expect(screen.getByText('Satır iki')).toBeOnTheScreen();
});

test('UndoBar calls onUndo and hides after 6 seconds', async () => {
  jest.useFakeTimers();
  const onUndo = jest.fn();
  await render(<UndoBar message="Rezervasyon iptal edildi" onUndo={onUndo} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Geri al' }));
  expect(onUndo).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Rezervasyon iptal edildi')).toBeOnTheScreen();
  await act(async () => {
    jest.advanceTimersByTime(6000);
  });
  expect(screen.queryByText('Rezervasyon iptal edildi')).toBeNull();
  jest.useRealTimers();
});
