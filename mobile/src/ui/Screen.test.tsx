import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { Screen } from './Screen';

const [CONTENT, BAR] = ['content', 'bar'];

test.each([true, false])('bar renders under the content (scroll=%s)', async (scroll) => {
  await render(
    <Screen scroll={scroll} bar={<Text>{BAR}</Text>}>
      <Text>{CONTENT}</Text>
    </Screen>,
  );
  expect(screen.getByText(CONTENT)).toBeOnTheScreen();
  expect(screen.getByText(BAR)).toBeOnTheScreen();
});

test('without bar nothing extra is rendered', async () => {
  await render(
    <Screen>
      <Text>{CONTENT}</Text>
    </Screen>,
  );
  expect(screen.queryByText(BAR)).toBeNull();
});

test('scroll + bar: one scaffold for forms and details', async () => {
  const ref = createRef<ComponentRef<typeof ScrollView>>();
  const onContentSizeChange = jest.fn();
  await render(
    <Screen scroll bar={<Text>{BAR}</Text>} scrollRef={ref} onContentSizeChange={onContentSizeChange}>
      <Text>{CONTENT}</Text>
    </Screen>,
  );
  const scroll = screen.getByTestId('screen-scroll');
  expect(scroll.props.automaticallyAdjustKeyboardInsets).toBe(true);
  expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
  expect(ref.current).not.toBeNull();
  // Room under the last field, as the forms had.
  const content = StyleSheet.flatten(screen.getByTestId('screen-content').props.style);
  expect(content).toMatchObject({ padding: 16, paddingBottom: 32 });
  await fireEvent(scroll, 'contentSizeChange', 100, 200);
  expect(onContentSizeChange).toHaveBeenCalledWith(100, 200);
});
