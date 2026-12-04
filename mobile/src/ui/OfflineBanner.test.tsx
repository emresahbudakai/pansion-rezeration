import NetInfo from '@react-native-community/netinfo';
import { act, render, screen } from '@testing-library/react-native';

import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';

import { OfflineBanner } from './OfflineBanner';

jest.mock('@react-native-community/netinfo', () =>
  jest.requireActual('@react-native-community/netinfo/jest/netinfo-mock'),
);

const metrics = { frame: { x: 0, y: 0, width: 360, height: 640 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

test('shows banner when NetInfo reports offline, hides when back', async () => {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <OfflineBanner />
    </SafeAreaProvider>,
  );
  expect(screen.queryByText('İnternet bağlantısı yok')).toBeNull();

  const listener = (NetInfo.addEventListener as jest.Mock).mock.calls[0][0] as (s: { isConnected: boolean }) => void;

  await act(async () => listener({ isConnected: false }));
  expect(screen.getByText('İnternet bağlantısı yok')).toBeOnTheScreen();

  await act(async () => listener({ isConnected: true }));
  expect(screen.queryByText('İnternet bağlantısı yok')).toBeNull();
});
