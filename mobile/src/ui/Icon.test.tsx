import { render, screen } from '@testing-library/react-native';

import { Icon, type IconName } from '@/ui/Icon';

const NAMES: IconName[] = ['occupancy', 'today', 'guests', 'settings', 'add', 'call', 'whatsapp', 'share', 'back', 'chevronRight', 'chevronLeft', 'close', 'search', 'edit', 'checkmark', 'arrived', 'cash'];

describe('Icon', () => {
  it.each(NAMES)('renders %s', async (name) => {
    await render(<Icon name={name} />);
    expect(screen.getAllByTestId(/^icon-/)).toHaveLength(1);
  });

  it('uses size 22 by default and the given size and color', async () => {
    const { rerender } = await render(<Icon name="add" />);
    expect(screen.getByTestId('icon-add').props.style.fontSize).toBe(22);
    await rerender(<Icon name="add" size={30} color="#123456" />);
    expect(screen.getByTestId('icon-add').props.style).toMatchObject({ fontSize: 30, color: '#123456' });
  });
});
