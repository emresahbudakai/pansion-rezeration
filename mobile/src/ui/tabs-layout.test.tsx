import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import TabsLayout from '../../app/(app)/(tabs)/_layout';

type ScreenProps = { name: string; options: { tabBarIcon?: (p: { color: string; size: number; focused: boolean }) => ReactElement } };
type LabelFn = (p: { focused: boolean; color: string; children: string }) => ReactElement<{ style: { fontWeight: string } }>;
const mockScreens: ScreenProps[] = [];
const mockScreenOptions: { tabBarLabel?: LabelFn }[] = [];
jest.mock('expo-router', () => {
  const Tabs = function Tabs({ children, screenOptions }: { children: unknown; screenOptions: object }) {
    mockScreenOptions.push(screenOptions);
    return children;
  };
  Tabs.Screen = function Screen(props: ScreenProps) {
    mockScreens.push(props);
    return null;
  };
  return { Tabs };
});

describe('TabsLayout', () => {
  it('gives each tab its icon', async () => {
    await render(<TabsLayout />);
    expect(mockScreens.map((s) => s.name)).toEqual(['(occupancy)', '(today)', '(guests)', 'settings']);
    const expected = ['calendar-outline', 'sunny-outline', 'people-outline', 'settings-outline'];
    for (const [i, s] of mockScreens.entries()) {
      const { unmount } = await render(s.options.tabBarIcon!({ color: '#000', size: 24, focused: true }));
      expect(screen.getByTestId(`icon-${expected[i]}`)).toBeTruthy();
      await unmount();
    }
  });

  it('bolds only the active tab label', () => {
    const label = mockScreenOptions[0].tabBarLabel!;
    expect(label({ focused: true, color: '#000', children: 'A' }).props.style.fontWeight).toBe('700');
    expect(label({ focused: false, color: '#000', children: 'A' }).props.style.fontWeight).toBe('400');
  });
});
