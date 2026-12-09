import type { ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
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

/** `bar`: a sticky ActionBar placed under the content, outside the scroll area. */
export function Screen({ children, scroll = false, bar }: { children: ReactNode; scroll?: boolean; bar?: ReactNode }) {
  const { colors } = useTheme();
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={styles.grow}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag">
      <DismissKeyboard style={styles.content}>{children}</DismissKeyboard>
    </ScrollView>
  ) : (
    <DismissKeyboard style={[styles.content, styles.fill]}>{children}</DismissKeyboard>
  );
  return (
    <SafeAreaView edges={bar ? ['top', 'left', 'right'] : undefined} style={[styles.root, { backgroundColor: colors.background }]}>
      {bar ? (
        <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'android' ? 'height' : undefined}>
          <View style={styles.root}>{body}</View>
          {bar}
        </KeyboardAvoidingView>
      ) : (
        body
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
