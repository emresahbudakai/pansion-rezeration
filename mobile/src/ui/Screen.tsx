import type { ReactNode } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Fills its parent; a tap on empty space closes the keyboard. Taps on buttons/inputs inside still work. */
export function DismissKeyboard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessible={false} onPress={Keyboard.dismiss} style={style}>
      {children}
    </Pressable>
  );
}

export function Screen({ children, scroll = false }: { children: ReactNode; scroll?: boolean }) {
  const { colors } = useTheme();
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.grow}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag">
          <DismissKeyboard style={styles.content}>{children}</DismissKeyboard>
        </ScrollView>
      ) : (
        <DismissKeyboard style={[styles.content, styles.fill]}>{children}</DismissKeyboard>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space.lg, gap: space.md },
  grow: { flexGrow: 1 },
  fill: { flex: 1 },
});
