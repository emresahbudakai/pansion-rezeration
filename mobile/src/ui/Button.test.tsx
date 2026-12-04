import { fireEvent, render, screen } from '@testing-library/react-native';

import { Button } from './Button';

test('loading button is disabled and shows spinner', async () => {
  const onPress = jest.fn();
  await render(<Button title="Kaydet" onPress={onPress} loading />);

  const button = screen.getByRole('button');
  expect(button).toBeDisabled();
  expect(button.props.accessibilityState).toMatchObject({ busy: true });
  expect(screen.getByTestId('button-spinner')).toBeOnTheScreen();

  await fireEvent.press(button);
  expect(onPress).not.toHaveBeenCalled();
});

test('title scales with font size', async () => {
  await render(<Button title="Kaydet" onPress={() => {}} />);
  expect(screen.getByText('Kaydet').props.allowFontScaling).not.toBe(false);
});
