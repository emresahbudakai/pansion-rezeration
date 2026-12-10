import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, StyleSheet, type StyleProp, type TextStyle } from 'react-native';

import '@/i18n';

import { dark, light } from '@/theme/colors';

import { DialogProvider, useChoice, useConfirm } from './Dialog';

let result: unknown;
function Probe({ destructive = false, info = false, keepEditing = false }) {
  const cancelLabel = info ? undefined : keepEditing ? 'Düzenlemeye devam et' : 'Vazgeç';
  const confirm = useConfirm();
  const choose = useChoice();
  return (
    <>
      <Pressable
        testID="ask"
        onPress={() => void confirm({ title: 'Başlık', message: 'Mesaj', confirmLabel: 'Tamam', cancelLabel, destructive }).then((v) => (result = v))}
      />
      <Pressable
        testID="choose"
        onPress={() =>
          void choose({
            title: 'Seç',
            choices: [
              { label: 'Biri', value: 'one' },
              { label: 'Hepsi', value: 'all', destructive: true },
            ],
            cancelLabel: 'Vazgeç',
          }).then((v) => (result = v))
        }
      />
    </>
  );
}

const open = async (which = 'ask') => {
  result = undefined;
  await fireEvent.press(screen.getByTestId(which));
};
const flat = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as StyleProp<TextStyle>) ?? {};

test('shows title, message and stacked buttons; confirm resolves true', async () => {
  await render(<DialogProvider><Probe /></DialogProvider>);
  expect(screen.queryByText('Başlık')).toBeNull();
  await open();
  expect(screen.getByText('Başlık')).toBeTruthy();
  expect(screen.getByText('Mesaj')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Tamam' }));
  await act(async () => {});
  expect(result).toBe(true);
  expect(screen.queryByText('Başlık')).toBeNull();
});

test('cancel button resolves false', async () => {
  await render(<DialogProvider><Probe /></DialogProvider>);
  await open();
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  await act(async () => {});
  expect(result).toBe(false);
});

test('the plain "Vazgeç" is the grey outlined button; any other cancel label has the primary outline', async () => {
  const { rerender } = await render(<DialogProvider><Probe /></DialogProvider>);
  await open();
  expect(flat(screen.getByRole('button', { name: 'Vazgeç' })).borderColor).toBe(light.textMuted);
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  await rerender(<DialogProvider><Probe keepEditing /></DialogProvider>);
  await open();
  expect(flat(screen.getByRole('button', { name: 'Düzenlemeye devam et' })).borderColor).toBe(light.primary);
});

test('backdrop tap and Android back resolve false', async () => {
  await render(<DialogProvider><Probe /></DialogProvider>);
  await open();
  await fireEvent.press(screen.getByTestId('dialog-backdrop'));
  await act(async () => {});
  expect(result).toBe(false);
  await open();
  await fireEvent(screen.getByTestId('dialog').parent!.parent!, 'requestClose');
  await act(async () => {});
  expect(result).toBe(false);
});

test('without cancelLabel only the confirm button shows', async () => {
  await render(<DialogProvider><Probe info /></DialogProvider>);
  await open();
  expect(screen.getByRole('button', { name: 'Tamam' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Vazgeç' })).toBeNull();
});

test('destructive confirm is the outlined danger button, otherwise primary filled', async () => {
  const { rerender } = await render(<DialogProvider><Probe destructive /></DialogProvider>);
  await open();
  expect(flat(screen.getByRole('button', { name: 'Tamam' })).borderColor).toBe(light.danger);
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  await rerender(<DialogProvider><Probe /></DialogProvider>);
  await open();
  expect(flat(screen.getByRole('button', { name: 'Tamam' })).backgroundColor).toBe(light.primary);
  expect(dark.danger).toBeTruthy();
});

test('useChoice resolves the chosen value, null on cancel', async () => {
  await render(<DialogProvider><Probe /></DialogProvider>);
  await open('choose');
  await fireEvent.press(screen.getByRole('button', { name: 'Hepsi' }));
  await act(async () => {});
  expect(result).toBe('all');
  await open('choose');
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  await act(async () => {});
  expect(result).toBeNull();
});
