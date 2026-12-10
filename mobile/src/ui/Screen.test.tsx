import { fireEvent, render, screen } from '@testing-library/react-native';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { HeaderShownContext } from 'expo-router/react-navigation';
import { createRef, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { Screen } from './Screen';

const [CONTENT, OVERLAY] = ['content', 'overlay'];

test.each([true, false])('content renders (scroll=%s) and no overlay is rendered without one', async (scroll) => {
  await render(
    <Screen scroll={scroll}>
      <Text>{CONTENT}</Text>
    </Screen>,
  );
  expect(screen.getByText(CONTENT)).toBeOnTheScreen();
  expect(screen.queryByTestId('screen-overlay')).toBeNull();
});

test('scroll: keyboard-aware scroll view with a ref, size callback and room under the last field', async () => {
  const ref = createRef<ComponentRef<typeof ScrollView>>();
  const onContentSizeChange = jest.fn();
  await render(
    <Screen scroll scrollRef={ref} onContentSizeChange={onContentSizeChange}>
      <Text>{CONTENT}</Text>
    </Screen>,
  );
  const scroll = screen.getByTestId('screen-scroll');
  expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
  expect(ref.current).not.toBeNull();
  const content = StyleSheet.flatten(screen.getByTestId('screen-content').props.style);
  expect(content).toMatchObject({ padding: 16, paddingBottom: 32 });
  await fireEvent(scroll, 'contentSizeChange', 100, 200);
  expect(onContentSizeChange).toHaveBeenCalledWith(100, 200);
});

test('overlay is pinned to the bottom without replacing the content tree', async () => {
  const view = await render(
    <Screen scroll>
      <Text>{CONTENT}</Text>
    </Screen>,
  );
  const before = screen.getByTestId('screen-scroll');
  await view.rerender(
    <Screen scroll overlay={<Text>{OVERLAY}</Text>}>
      <Text>{CONTENT}</Text>
    </Screen>,
  );
  expect(screen.getByText(OVERLAY)).toBeOnTheScreen();
  expect(StyleSheet.flatten(screen.getByTestId('screen-overlay').props.style)).toMatchObject({ position: 'absolute', bottom: 0 });
  expect(screen.getByTestId('screen-scroll')).toBe(before);
});

test.each([
  [false, undefined, { top: 'additive', bottom: 'additive' }],
  [true, undefined, { top: 'off', bottom: 'additive' }],
  [false, 64, { top: 'additive', bottom: 'off' }],
  [true, 64, { top: 'off', bottom: 'off' }],
])('system bar padding only where no header (%s) / tab bar (%s) keeps clear of it', async (header, tabBar, edges) => {
  await render(
    <HeaderShownContext.Provider value={header}>
      <BottomTabBarHeightContext.Provider value={tabBar}>
        <Screen>
          <Text>{CONTENT}</Text>
        </Screen>
      </BottomTabBarHeightContext.Provider>
    </HeaderShownContext.Provider>,
  );
  expect(screen.getByTestId('screen').props.edges).toMatchObject({ ...edges, left: 'additive', right: 'additive' });
});
