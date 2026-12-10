import { fireEvent, render, screen } from '@testing-library/react-native';

import '@/i18n';
import { DialogProvider } from '@/ui/Dialog';

import { AccessRemovedNotice } from './AccessRemovedNotice';

let mockRemoved = false;
const mockDismiss = jest.fn();
jest.mock('./SessionProvider', () => ({
  useSession: () => ({ accessRemoved: mockRemoved, dismissAccessRemoved: mockDismiss }),
}));

const show = () =>
  render(
    <DialogProvider>
      <AccessRemovedNotice />
    </DialogProvider>,
  );

test('says that the access was removed, once', async () => {
  mockRemoved = true;
  await show();
  expect(await screen.findByText('Erişiminiz kaldırıldı')).toBeOnTheScreen();
  expect(mockDismiss).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Tamam' }));
  expect(screen.queryByText('Erişiminiz kaldırıldı')).toBeNull();
});

test('is silent otherwise', async () => {
  mockRemoved = false;
  await show();
  expect(screen.queryByTestId('dialog')).toBeNull();
});
