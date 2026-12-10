import { fireEvent, render, screen, within } from '@testing-library/react-native';
import * as ReactNative from 'react-native';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';

import { dark, light } from '@/theme/colors';
import { hit, space, type } from '@/theme/tokens';

import { ActionBar } from './ActionBar';
import { ActionTile, ActionTileRow } from './ActionTile';
import { Avatar } from './Avatar';
import { Button } from './Button';
import { Card, useCardStyle } from './Card';
import { Checkbox } from './Checkbox';
import { ChoiceChip, ChoiceChipGroup } from './ChoiceChip';
import { Fab } from './Fab';
import { IconButton } from './IconButton';
import { InfoRow } from './InfoRow';
import { ListRow } from './ListRow';
import { PersonHeader } from './PersonHeader';
import { Pill } from './Pill';
import { ScreenHeader } from './ScreenHeader';
import { SectionHeader } from './SectionHeader';
import { Segmented } from './Segmented';
import { Sheet } from './Sheet';
import { StatusBadge } from './StatusBadge';
import { Tag } from './Tag';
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

  test('Button danger is outlined red with no fill and red text', async () => {
    await render(<Button title="Sil" variant="danger" onPress={jest.fn()} />);
    expect(flat(screen.getByRole('button')).backgroundColor).toBeUndefined();
    expect(flat(screen.getByRole('button'))).toMatchObject({ borderColor: colors.danger, borderWidth: 1.5 });
    expect(flat(screen.getByText('Sil')).color).toBe(colors.danger);
  });

  test('Button sizes come from the tokens: 44 dp tall, lg x sm padding, bodyStrong title', async () => {
    await render(<Button title="Kaydet" onPress={jest.fn()} />);
    expect(flat(screen.getByRole('button'))).toMatchObject({ minHeight: hit.min, paddingHorizontal: space.lg, paddingVertical: space.sm });
    expect(flat(screen.getByText('Kaydet'))).toMatchObject({ fontSize: type.bodyStrong.fontSize, fontWeight: type.bodyStrong.fontWeight });
  });

  test('Button secondary has a primary border and text, and an optional icon', async () => {
    await render(<Button title="Opsiyonlu kaydet" variant="secondary" icon="add" onPress={jest.fn()} />);
    expect(flat(screen.getByRole('button')).borderColor).toBe(colors.primary);
    expect(flat(screen.getByText('Opsiyonlu kaydet')).color).toBe(colors.primary);
    expect(screen.getByTestId('icon-add')).toBeOnTheScreen();
  });

  test('Button quiet is outlined in grey like every other button has a frame, 44 dp tall', async () => {
    await render(<Button title="Vazgeç" variant="quiet" fullWidth onPress={jest.fn()} />);
    const button = screen.getByRole('button', { name: 'Vazgeç' });
    expect(flat(button).backgroundColor).toBeUndefined();
    expect(flat(button).borderWidth).toBe(1.5);
    expect(flat(button).borderColor).toBe(colors.textMuted);
    expect(flat(button).minHeight).toBeGreaterThanOrEqual(hit.min);
    expect(flat(screen.getByText('Vazgeç')).color).toBe(colors.textMuted);
  });

  test('a compact Button is lower but keeps a 44 dp touch area', async () => {
    await render(<Button title="Geldi" compact onPress={jest.fn()} />);
    const button = screen.getByRole('button', { name: 'Geldi' });
    const { minHeight } = flat(button) as { minHeight: number };
    expect(minHeight).toBeLessThan(hit.min);
    expect(minHeight + button.props.hitSlop.top + button.props.hitSlop.bottom).toBeGreaterThanOrEqual(hit.min);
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

  test('IconButton is a 44 dp labelled button around a surfaceAlt square with the icon', async () => {
    const onPress = jest.fn();
    const { rerender } = await render(<IconButton icon="chevronLeft" accessibilityLabel="Önceki" onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Önceki' });
    expect(flat(button).width).toBeGreaterThanOrEqual(hit.min);
    expect(flat(button).height).toBeGreaterThanOrEqual(hit.min);
    expect(flat(screen.getByTestId('icon-button-square')).backgroundColor).toBe(colors.surfaceAlt);
    expect(screen.getByTestId('icon-chevron-back')).toBeOnTheScreen();
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
    await rerender(<IconButton icon="chevronLeft" accessibilityLabel="Önceki" onPress={onPress} disabled />);
    expect(screen.getByRole('button', { name: 'Önceki' })).toBeDisabled();
  });

  test('Pill is a soft primary button, 44 dp tall to touch', async () => {
    const onPress = jest.fn();
    await render(<Pill title="Bugün" onPress={onPress} />);
    const pill = screen.getByRole('button', { name: 'Bugün' });
    expect(flat(pill).minHeight).toBeGreaterThanOrEqual(hit.min);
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
    // Both labels use the text colour on the surfaceAlt track (muted text is below 4.5:1 there).
    expect(flat(screen.getByText('Bugün')).color).toBe(colors.text);
    expect(flat(screen.getByText('Yarın')).color).toBe(colors.text);
    await fireEvent.press(screen.getByRole('tab', { name: 'Yarın' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });

  test('Avatar shows initials in soft primary, or status colours for a kind', async () => {
    const { rerender } = await render(<Avatar name="Mehmet Ali Karaosmanoğlu" />);
    expect(flat(screen.getByText('MK', { includeHiddenElements: true })).color).toBe(colors.onPrimarySoft);
    await rerender(<Avatar name="ismail özkan" kind="checkedIn" />);
    expect(flat(screen.getByText('İÖ', { includeHiddenElements: true })).color).toBe(colors.status.checkedIn.onFill);
  });

  test('Avatar has two named sizes: md 40, lg 52', async () => {
    const circle = () => screen.getByTestId('avatar', { includeHiddenElements: true });
    const { rerender } = await render(<Avatar name="Ali Veli" />);
    expect(flat(circle())).toMatchObject({ width: 40, height: 40 });
    await rerender(<Avatar name="Ali Veli" size="lg" />);
    expect(flat(circle())).toMatchObject({ width: 52, height: 52 });
  });

  test('PersonHeader: large initials, heading name, muted phone and detail line', async () => {
    await render(<PersonHeader name="Mehmet Ali Karaosmanoğlu" phone="+905321112233" detail="3 kez geldi" />);
    expect(screen.getByText('MK', { includeHiddenElements: true })).toBeOnTheScreen();
    const name = screen.getByRole('header', { name: 'Mehmet Ali Karaosmanoğlu' });
    expect(flat(name)).toMatchObject({ color: colors.text, fontSize: 20 });
    expect(screen.getByText('+905321112233')).toBeOnTheScreen();
    expect(screen.getByText('3 kez geldi')).toBeOnTheScreen();
    expect(flat(screen.getByText('+905321112233 · 3 kez geldi')).color).toBe(colors.textMuted);
  });

  test('PersonHeader name can be a 44 dp link', async () => {
    const onPress = jest.fn();
    await render(<PersonHeader name="Ali Veli" onNamePress={onPress} nameHint="Misafiri açar" />);
    const link = screen.getByRole('link', { name: 'Ali Veli' });
    expect(link.props.accessibilityHint).toBe('Misafiri açar');
    expect(flat(link).minHeight).toBeGreaterThanOrEqual(hit.min);
    expect(screen.queryByText('·')).toBeNull();
    await fireEvent.press(link);
    expect(onPress).toHaveBeenCalledTimes(1);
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

  test('multiline TextField is at least three lines tall and has no fixed height', async () => {
    await render(<TextField label="Not" value="" onChangeText={jest.fn()} multiline />);
    const input = flat(screen.getByLabelText('Not'));
    expect(input.minHeight).toBe(60);
    expect(input.height).toBeUndefined();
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

  test('Tag is a soft primary label, not a button', async () => {
    await render(<Tag label={BADGE} />);
    expect(flat(screen.getByTestId('tag')).backgroundColor).toBe(colors.primarySoft);
    expect(flat(screen.getByText(BADGE)).color).toBe(colors.onPrimarySoft);
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('Checkbox is a 44 dp labelled checkbox with a tick when checked', async () => {
    const onPress = jest.fn();
    const { rerender } = await render(<Checkbox label="Kapora alındı mı?" checked={false} onPress={onPress} />);
    const box = screen.getByRole('checkbox', { name: 'Kapora alındı mı?' });
    expect(box).not.toBeChecked();
    expect(flat(box).minHeight).toBeGreaterThanOrEqual(hit.min);
    expect(flat(screen.getByTestId('checkbox-box')).borderColor).toBe(colors.primary);
    expect(screen.queryByTestId('icon-checkmark')).toBeNull();
    await fireEvent.press(box);
    expect(onPress).toHaveBeenCalledTimes(1);
    await rerender(<Checkbox label="Kapora alındı mı?" checked onPress={onPress} />);
    expect(screen.getByRole('checkbox', { name: 'Kapora alındı mı?' })).toBeChecked();
    expect(flat(screen.getByTestId('checkbox-box')).backgroundColor).toBe(colors.primary);
    expect(screen.getByTestId('icon-checkmark')).toBeOnTheScreen();
  });

  test('ChoiceChip is a radio filled with the primary colour when picked', async () => {
    const onPress = jest.fn();
    const { rerender } = await render(<ChoiceChip label="Oda 101" selected={false} onPress={onPress} />);
    const chip = screen.getByRole('radio', { name: 'Oda 101' });
    expect(chip).not.toBeChecked();
    expect(flat(chip).minHeight).toBeGreaterThanOrEqual(hit.min);
    expect(flat(chip).backgroundColor).toBe(colors.surface);
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalledTimes(1);
    await rerender(<ChoiceChip label="Oda 101" selected onPress={onPress} />);
    expect(screen.getByRole('radio', { name: 'Oda 101' })).toBeChecked();
    expect(flat(screen.getByRole('radio', { name: 'Oda 101' })).backgroundColor).toBe(colors.primary);
    expect(flat(screen.getByText('Oda 101')).color).toBe(colors.onPrimary);
  });

  test('ChoiceChipGroup is a labelled, wrapping radiogroup with 8 dp gaps', async () => {
    await render(
      <ChoiceChipGroup accessibilityLabel="Misafir şu an pansiyonda mı?">
        <ChoiceChip label="Evet" selected onPress={jest.fn()} />
        <ChoiceChip label="Hayır" selected={false} onPress={jest.fn()} />
      </ChoiceChipGroup>,
    );
    // Not itself focusable (that would hide the radios), so it is found by its label.
    const group = screen.getByLabelText('Misafir şu an pansiyonda mı?');
    expect(group.props.accessibilityRole).toBe('radiogroup');
    expect(flat(group)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', gap: 8 });
    expect(within(group).getByRole('radio', { name: 'Evet', checked: true })).toBeOnTheScreen();
    expect(flat(within(group).getByText('Evet')).color).toBe(colors.onPrimary);
    expect(flat(within(group).getByText('Hayır')).color).toBe(colors.text);
  });

  test('ChoiceChip can be disabled: not pressable, dimmed, reported disabled', async () => {
    const onPress = jest.fn();
    await render(<ChoiceChip label="Oda 101" selected={false} disabled onPress={onPress} />);
    const chip = screen.getByRole('radio', { name: 'Oda 101' });
    expect(chip).toBeDisabled();
    await fireEvent.press(chip);
    expect(onPress).not.toHaveBeenCalled();
    expect(flat(chip).opacity).toBeLessThan(1);
  });

  test('a selected card adds a 2 px primary frame', async () => {
    const Probe = ({ selected }: { selected: boolean }) => <ReactNative.View testID="probe" style={useCardStyle({ selected })} />;
    const { rerender } = await render(<Probe selected={false} />);
    expect(flat(screen.getByTestId('probe')).borderColor).not.toBe(colors.primary);
    await rerender(<Probe selected />);
    expect(flat(screen.getByTestId('probe'))).toMatchObject({ borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.surface });
  });

  test('Card takes a testID', async () => {
    await render(
      <Card testID="room-card-r-1">
        <Text>{BODY}</Text>
      </Card>,
    );
    expect(screen.getByTestId('room-card-r-1')).toBeOnTheScreen();
  });

  test('ActionBar holds its buttons', async () => {
    await render(
      <ActionBar>
        <Button title="Kaydet" onPress={jest.fn()} />
      </ActionBar>,
    );
    expect(screen.getByTestId('action-bar')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Kaydet' })).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('ActionBar shows one short danger message above its buttons', async () => {
    const LONG = 'Bu kayıt az önce başka biri tarafından değiştirildi. '.repeat(5);
    await render(
      <ActionBar message={LONG}>
        <Button title="Kaydet" onPress={jest.fn()} />
      </ActionBar>,
    );
    const message = screen.getByRole('alert');
    expect(message).toHaveTextContent(LONG.trim());
    expect(message.props.numberOfLines).toBe(2);
    expect(flat(message)).toMatchObject({ color: colors.danger, fontSize: 12 });
    // Message first, then the buttons.
    const bar = screen.getByTestId('action-bar');
    const order = within(bar).getAllByText(/./).map((n) => n.props.children);
    expect(order[0]).toBe(LONG);
  });

  test('ActionTile is an equal-width 44 dp labelled button with its icon', async () => {
    const onPress = jest.fn();
    await render(
      <ActionTileRow>
        <ActionTile icon="call" label="Ara" onPress={onPress} />
        <ActionTile icon="share" label="Paylaş" onPress={jest.fn()} />
      </ActionTileRow>,
    );
    const tile = screen.getByRole('button', { name: 'Ara' });
    expect(flat(tile)).toMatchObject({ flex: 1, backgroundColor: colors.surface });
    expect(flat(tile).minHeight).toBeGreaterThanOrEqual(hit.min);
    expect(flat(screen.getByText('Ara')).color).toBe(colors.text);
    expect(screen.getByTestId('icon-call-outline', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByTestId('action-tiles')).toBeOnTheScreen();
    await fireEvent.press(tile);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('Sheet dims the screen behind a surface panel and closes on the backdrop', async () => {
    const onClose = jest.fn();
    await render(
      <Sheet visible onClose={onClose}>
        <Text>{BODY}</Text>
      </Sheet>,
    );
    expect(screen.getByText(BODY)).toBeOnTheScreen();
    expect(flat(screen.getByTestId('sheet-backdrop')).backgroundColor).toBe(colors.overlay);
    expect(flat(screen.getByTestId('sheet')).backgroundColor).toBe(colors.surface);
    await fireEvent.press(screen.getByTestId('sheet-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test('Sheet lifts its panel above the keyboard: backdrop and panel sit in a keyboard-avoiding view', async () => {
    await render(
      <Sheet visible onClose={jest.fn()}>
        <Text>{BODY}</Text>
      </Sheet>,
    );
    const avoider = screen.getByTestId('sheet-avoider');
    expect(within(avoider).getByTestId('sheet')).toBeOnTheScreen();
    expect(within(avoider).getByTestId('sheet-backdrop')).toBeOnTheScreen();
  });

  test('Sheet keeps its content above the system gesture bar: bottom inset plus space.lg', async () => {
    const metrics = { frame: { x: 0, y: 0, width: 360, height: 800 }, insets: { top: 0, left: 0, right: 0, bottom: 34 } };
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <Sheet visible onClose={jest.fn()}>
          <Text>{BODY}</Text>
        </Sheet>
      </SafeAreaProvider>,
    );
    expect(flat(screen.getByTestId('sheet')).paddingBottom).toBe(34 + space.lg);
  });

  test('ListRow takes an accessibility label', async () => {
    await render(<ListRow title="Oda 102" subtitle="2 kişi" accessibilityLabel="Oda 102, 2 kişi, Geldi" onPress={jest.fn()} />);
    // No margin of its own: the list around the rows sets the 8 dp gap, so spacing never doubles.
    expect(flat(screen.getByRole('button', { name: 'Oda 102, 2 kişi, Geldi' })).marginBottom).toBeUndefined();
  });
});

const VALUE = '2 kişi';
test('InfoRow shows the label and the value', async () => {
  await render(<InfoRow label="Kişi sayısı"><Text>{VALUE}</Text></InfoRow>);
  expect(screen.getByText('Kişi sayısı')).toBeOnTheScreen();
  expect(screen.getByText('2 kişi')).toBeOnTheScreen();
});

test('a Tag with onPress is a tappable small chip', async () => {
  const onPress = jest.fn();
  await render(
    <Tag label="Zeynep" onPress={onPress} />,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Zeynep' }));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('a tappable Tag has a touch area of at least 44 dp', async () => {
  await render(<Tag label="Zeynep" onPress={jest.fn()} />);
  expect(StyleSheet.flatten(screen.getByRole('button', { name: 'Zeynep' }).props.style).minHeight).toBeGreaterThanOrEqual(44);
});
