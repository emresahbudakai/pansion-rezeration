import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { BackHandler } from 'react-native';

import '@/i18n';

import { useTranslation } from 'react-i18next';

import { Button } from './Button';
import { DialogProvider } from './Dialog';
import { FormCancel, useFormCancel } from './FormCancel';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack }),
  // The header is drawn by the navigator; here the header-left element is rendered in place.
  Stack: { Screen: ({ options }: { options: { headerLeft?: () => React.ReactNode } }) => options.headerLeft?.() ?? null },
  useFocusEffect: (effect: () => void | (() => void)) => jest.requireActual('react').useEffect(effect, [effect]),
}));

// A form in miniature: the header arrow plus a bottom "Vazgeç" that share one handler.
const mockLeave = jest.fn();
function Form({ dirty, onLeave }: { dirty: boolean; onLeave?: () => void }) {
  const { t } = useTranslation();
  const cancel = useFormCancel(dirty, onLeave);
  return (
    <>
      <FormCancel onCancel={cancel} />
      <Button variant="quiet" title={t('common.cancel')} onPress={cancel} fullWidth />
    </>
  );
}
const renderForm = (dirty: boolean) =>
  render(
    <DialogProvider>
      <Form dirty={dirty} />
    </DialogProvider>,
  );

let hardwareBack: (() => boolean | null | undefined) | null;
beforeEach(() => {
  jest.clearAllMocks();
  hardwareBack = null;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
    hardwareBack = () => handler({} as Parameters<typeof handler>[0]);
    return { remove: () => (hardwareBack = null) };
  });
});
afterEach(() => jest.restoreAllMocks());

const settle = () => act(async () => {});

test('the header arrow leaves an untouched form right away', async () => {
  await renderForm(false);
  await fireEvent.press(screen.getByRole('button', { name: 'Geri' }));
  expect(screen.queryByText('Değişiklikler kaydedilmeyecek')).toBeNull();
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test('with unsaved changes the arrow asks first and leaves only when confirmed', async () => {
  await renderForm(true);
  await fireEvent.press(screen.getByRole('button', { name: 'Geri' }));
  expect(screen.getByText('Değişiklikler kaydedilmeyecek')).toBeTruthy();
  expect(mockBack).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Çık' }));
  await settle();
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test('"Düzenlemeye devam et" keeps the form open', async () => {
  await renderForm(true);
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Düzenlemeye devam et' }));
  await settle();
  expect(mockBack).not.toHaveBeenCalled();
  expect(screen.queryByText('Değişiklikler kaydedilmeyecek')).toBeNull();
});

test('Android back with unsaved changes asks the same; an untouched form leaves it to the system', async () => {
  const { rerender } = await renderForm(false);
  expect(hardwareBack).toBeNull();
  await rerender(
    <DialogProvider>
      <Form dirty />
    </DialogProvider>,
  );
  let handled: boolean | null | undefined;
  await act(async () => {
    handled = hardwareBack?.();
  });
  expect(handled).toBe(true);
  expect(screen.getByText('Değişiklikler kaydedilmeyecek')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Çık' }));
  await settle();
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test('with onLeave a dirty form asks and then calls onLeave instead of going back', async () => {
  await render(
    <DialogProvider>
      <Form dirty onLeave={mockLeave} />
    </DialogProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Vazgeç' }));
  expect(mockLeave).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Çık' }));
  await settle();
  expect(mockLeave).toHaveBeenCalledTimes(1);
  expect(mockBack).not.toHaveBeenCalled();
});
