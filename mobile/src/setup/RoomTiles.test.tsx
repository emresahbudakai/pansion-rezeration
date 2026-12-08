import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import '@/i18n';

import { RoomTiles } from './RoomTiles';

const beds = (names: string[], n = 2) => Object.fromEntries(names.map((name) => [name, n]));

test('tiles flow three to a row', async () => {
  const names = ['101', '102', '103', '104', '105', '106'];
  await render(<RoomTiles names={names} beds={beds(names)} onBedsChange={jest.fn()} />);
  const rows = screen.getAllByTestId('room-tile-row');
  expect(rows).toHaveLength(2);
  expect(rows[0].children).toHaveLength(3);
  expect(StyleSheet.flatten(rows[0].props.style).justifyContent).toBe('space-between');
});

test('a lone tile on the last row is centred', async () => {
  const names = ['101', '102', '103', '104'];
  await render(<RoomTiles names={names} beds={beds(names)} onBedsChange={jest.fn()} />);
  const rows = screen.getAllByTestId('room-tile-row');
  expect(rows).toHaveLength(2);
  expect(rows[1].children).toHaveLength(1);
  expect(StyleSheet.flatten(rows[1].props.style).justifyContent).toBe('center');
});

test('the bed stepper stops at 20', async () => {
  const onBedsChange = jest.fn();
  await render(<RoomTiles names={['101']} beds={{ '101': 20 }} onBedsChange={onBedsChange} />);
  expect(screen.getByRole('button', { name: 'Artır' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Azalt' }));
  expect(onBedsChange).toHaveBeenCalledWith('101', 19);
});
