import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { DismissKeyboard } from './Screen';

type Props = { visible: boolean; onClose: () => void; children: ReactNode };

/** Bottom sheet: the screen behind is dimmed; tapping it (or back) closes. Tapping the panel hides the keyboard; the panel rises above the keyboard (the Modal is its own window, so Screen's keyboard handling does not reach it). Its content stays above the system gesture bar. */
export function Sheet({ visible, onClose, children }: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView testID="sheet-avoider" behavior="padding" style={styles.root}>
        <Pressable testID="sheet-backdrop" style={[styles.backdrop, { backgroundColor: colors.overlay }]} onPress={onClose} accessible={false} />
        <View testID="sheet" style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border, paddingBottom: insets.bottom + space.lg }]}>
          <DismissKeyboard style={styles.content}>{children}</DismissKeyboard>
        </View>
      </KeyboardAvoidingView>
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
