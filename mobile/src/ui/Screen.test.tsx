import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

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
