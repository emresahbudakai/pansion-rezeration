import { fireEvent, render, screen } from '@testing-library/react-native';
import * as ReactNative from 'react-native';
import { StyleSheet, Text } from 'react-native';

import '@/i18n';

import { dark, light } from '@/theme/colors';

import { ActionBar } from './ActionBar';
import { Avatar } from './Avatar';
import { Button } from './Button';
import { Card } from './Card';
import { Fab } from './Fab';
import { IconButton } from './IconButton';
import { ListRow } from './ListRow';
import { Pill } from './Pill';
import { ScreenHeader } from './ScreenHeader';
import { SectionHeader } from './SectionHeader';
import { Segmented } from './Segmented';
import { StatusBadge } from './StatusBadge';
import { TextField } from './TextField';

const [BADGE, BODY, RIGHT] = ['3. gelişi', 'İçerik', 'Sağ'];
const flat = (el: { props: { style?: unknown } }) => (StyleSheet.flatten(el.props.style as ReactNative.StyleProp<ReactNative.TextStyle>) ?? {}) as ReactNative.TextStyle;

describe.each([
  ['light', light],
  ['dark', dark],
] as const)('%s scheme', (scheme, colors) => {
  beforeEach(() => {
    jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(scheme);
  });
  afterEach(() => jest.restoreAllMocks());

  test('Button primary is filled with the primary colour', async () => {
    await render(<Button title="Kaydet" onPress={jest.fn()} />);
    expect(flat(screen.getByRole('button')).backgroundColor).toBe(colors.primary);
    expect(flat(screen.getByText('Kaydet')).color).toBe(colors.onPrimary);
  });

  test('Button danger has no fill and red text', async () => {
    await render(<Button title="Sil" variant="danger" onPress={jest.fn()} />);
    expect(flat(screen.getByRole('button')).backgroundColor).toBeUndefined();
    expect(flat(screen.getByText('Sil')).color).toBe(colors.danger);
  });

  test('Button secondary has a primary border and text, and an optional icon', async () => {
    await render(<Button title="Opsiyonlu kaydet" variant="secondary" icon="add" onPress={jest.fn()} />);
    expect(flat(screen.getByRole('button')).borderColor).toBe(colors.primary);
    expect(flat(screen.getByText('Opsiyonlu kaydet')).color).toBe(colors.primary);
    expect(screen.getByTestId('icon-add')).toBeOnTheScreen();
  });

  test('Fab is a labelled button with the add icon', async () => {
    const onPress = jest.fn();
    await render(<Fab onPress={onPress} accessibilityLabel="Yeni rezervasyon" />);
    const fab = screen.getByRole('button', { name: 'Yeni rezervasyon' });
    expect(flat(fab).backgroundColor).toBe(colors.primary);
    expect(screen.getByTestId('icon-add')).toBeOnTheScreen();
    await fireEvent.press(fab);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('IconButton is a 48 dp labelled button around a surfaceAlt square with the icon', async () => {
    const onPress = jest.fn();
    const { rerender } = await render(<IconButton icon="chevronLeft" accessibilityLabel="Önceki" onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Önceki' });
    expect(flat(button).width).toBeGreaterThanOrEqual(48);
    expect(flat(button).height).toBeGreaterThanOrEqual(48);
    expect(flat(screen.getByTestId('icon-button-square')).backgroundColor).toBe(colors.surfaceAlt);
    expect(screen.getByTestId('icon-chevron-back')).toBeOnTheScreen();
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
    await rerender(<IconButton icon="chevronLeft" accessibilityLabel="Önceki" onPress={onPress} disabled />);
    expect(screen.getByRole('button', { name: 'Önceki' })).toBeDisabled();
  });

  test('Pill is a soft primary button, 48 dp tall to touch', async () => {
    const onPress = jest.fn();
    await render(<Pill title="Bugün" onPress={onPress} />);
    const pill = screen.getByRole('button', { name: 'Bugün' });
    expect(flat(pill).minHeight).toBeGreaterThanOrEqual(48);
    expect(flat(screen.getByTestId('pill')).backgroundColor).toBe(colors.primarySoft);
    expect(flat(screen.getByText('Bugün')).color).toBe(colors.onPrimarySoft);
    await fireEvent.press(pill);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('Segmented marks the selected tab and reports changes', async () => {
    const onChange = jest.fn();
    await render(
      <Segmented
        options={[
          { key: 'a', label: 'Bugün' },
          { key: 'b', label: 'Yarın' },
        ]}
        value="a"
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('tab', { name: 'Bugün', selected: true })).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Yarın', selected: false })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Yarın' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });

  test('Avatar shows initials in soft primary, or status colours for a kind', async () => {
    const { rerender } = await render(<Avatar name="Mehmet Ali Karaosmanoğlu" />);
    expect(flat(screen.getByText('MK', { includeHiddenElements: true })).color).toBe(colors.onPrimarySoft);
    await rerender(<Avatar name="ismail özkan" kind="checkedIn" />);
    expect(flat(screen.getByText('İÖ', { includeHiddenElements: true })).color).toBe(colors.status.checkedIn.onFill);
  });

  test('TextField border turns primary on focus and back on blur', async () => {
    const onBlur = jest.fn();
    await render(<TextField label="Telefon" value="" onChangeText={jest.fn()} onBlur={onBlur} />);
    const input = screen.getByLabelText('Telefon');
    expect(flat(screen.getByTestId('text-field-box')).borderColor).toBe(colors.border);
    await fireEvent(input, 'focus');
    expect(flat(screen.getByTestId('text-field-box')).borderColor).toBe(colors.primary);
    expect(flat(screen.getByText('Telefon')).color).toBe(colors.primary);
    await fireEvent(input, 'blur');
    expect(flat(screen.getByTestId('text-field-box')).borderColor).toBe(colors.border);
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  test('TextField with an error has a danger border and the message', async () => {
    await render(<TextField label="Telefon" value="" onChangeText={jest.fn()} error="Hatalı" trailing={<Text>{BADGE}</Text>} />);
    expect(flat(screen.getByTestId('text-field-box')).borderColor).toBe(colors.danger);
    expect(screen.getByRole('alert')).toHaveTextContent('Hatalı');
    expect(screen.getByText('3. gelişi')).toBeOnTheScreen();
  });

  test('StatusBadge is a filled pill with icon and label', async () => {
    await render(<StatusBadge kind="checkedIn" />);
    expect(flat(screen.getByLabelText('Geldi')).backgroundColor).toBe(colors.status.checkedIn.fill);
    expect(flat(screen.getByText('Geldi')).color).toBe(colors.status.checkedIn.onFill);
  });

  test('Card uses the surface, ListRow shows the left slot and stays a button', async () => {
    await render(
      <>
        <Card>
          <Text>{BODY}</Text>
        </Card>
        <ListRow title="Ahmet" left={<Avatar name="Ahmet" />} onPress={jest.fn()} />
      </>,
    );
    expect(screen.getByRole('button', { name: /Ahmet/ })).toBeOnTheScreen();
    expect(screen.getByText('A', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(flat(screen.getByTestId('card')).backgroundColor).toBe(colors.surface);
  });

  test('SectionHeader and ScreenHeader expose headers', async () => {
    await render(
      <>
        <SectionHeader title="Misafir" />
        <ScreenHeader title="Bugün" overline="9 Aralık" right={<Text>{RIGHT}</Text>} />
      </>,
    );
    expect(screen.getByRole('header', { name: 'Misafir' })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Bugün' })).toBeOnTheScreen();
    expect(screen.getByText('9 Aralık')).toBeOnTheScreen();
    expect(screen.getByText('Sağ')).toBeOnTheScreen();
  });

  test('ActionBar holds its buttons', async () => {
    await render(
      <ActionBar>
        <Button title="Kaydet" onPress={jest.fn()} />
      </ActionBar>,
    );
    expect(screen.getByTestId('action-bar')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Kaydet' })).toBeOnTheScreen();
  });
});
