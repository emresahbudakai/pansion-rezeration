import { render } from '@testing-library/react-native';

import TabsLayout from '../../app/(app)/(tabs)/_layout';

type ScreenProps = { name: string; options: { tabBarIcon?: (p: { color: string; size: number; focused: boolean }) => unknown } };
const mockScreens: ScreenProps[] = [];
jest.mock('expo-router', () => {
  const Tabs = function Tabs({ children }: { children: unknown }) {
    return children;
  };
  Tabs.Screen = function Screen(props: ScreenProps) {
    mockScreens.push(props);
    return null;
  };
  return { Tabs };
});

describe('TabsLayout', () => {
  it('gives each of the 4 tabs an icon', async () => {
    await render(<TabsLayout />);
    expect(mockScreens.map((s) => s.name)).toEqual(['(occupancy)', '(today)', '(guests)', 'settings']);
    for (const s of mockScreens) expect(typeof s.options.tabBarIcon).toBe('function');
  });
});
