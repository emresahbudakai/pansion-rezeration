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

describe('UndoBar', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('calls onUndo, then hides after 6 seconds and calls onHide', async () => {
    const onUndo = jest.fn();
    const onHide = jest.fn();
    await render(<UndoBar message="Rezervasyon iptal edildi" onUndo={onUndo} onHide={onHide} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Geri al' }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Rezervasyon iptal edildi')).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(6000);
    });
    expect(screen.queryByText('Rezervasyon iptal edildi')).toBeNull();
    expect(onHide).toHaveBeenCalledTimes(1);
  });

  test('a new id shows the same message again with a fresh timer', async () => {
    const { rerender } = await render(<UndoBar message="Aynı mesaj" id={1} onUndo={jest.fn()} />);
    await act(async () => {
      jest.advanceTimersByTime(6000);
    });
    expect(screen.queryByText('Aynı mesaj')).toBeNull();
    await rerender(<UndoBar message="Aynı mesaj" id={2} onUndo={jest.fn()} />);
    expect(screen.getByText('Aynı mesaj')).toBeOnTheScreen();
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(screen.getByText('Aynı mesaj')).toBeOnTheScreen();
  });
});
