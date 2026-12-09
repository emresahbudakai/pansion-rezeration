import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { DismissKeyboard } from './Screen';

type Props = { visible: boolean; onClose: () => void; children: ReactNode };

/** Bottom sheet: the screen behind is dimmed; tapping it (or back) closes. Tapping the panel hides the keyboard. Its content stays above the system gesture bar. */
export function Sheet({ visible, onClose, children }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable testID="sheet-backdrop" style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onClose} accessible={false} />
        <View testID="sheet" style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border, paddingBottom: insets.bottom + space.lg }]}>
          <DismissKeyboard style={styles.content}>{children}</DismissKeyboard>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill },
  sheet: {
    borderTopWidth: 1,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: space.lg,
  },
  content: { gap: space.sm },
});
