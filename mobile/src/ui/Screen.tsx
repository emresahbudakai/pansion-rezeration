import type { ComponentRef, ReactNode, Ref } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

/** Fills its parent; a tap on empty space closes the keyboard. Taps on buttons/inputs inside still work. */
export function DismissKeyboard({ children, style, testID }: { children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  return (
    <Pressable accessible={false} onPress={Keyboard.dismiss} style={style} testID={testID}>
      {children}
    </Pressable>
  );
}

type Props = {
  children: ReactNode;
  scroll?: boolean;
  /** A sticky ActionBar placed under the content, outside the scroll area. */
  bar?: ReactNode;
  /** For a scroll screen that brings something into view (e.g. a notice at the end). */
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  onContentSizeChange?: (width: number, height: number) => void;
};

/** The one scaffold for every screen: optional scroll (with room under the last field) and sticky bar. */
export function Screen({ children, scroll = false, bar, scrollRef, onContentSizeChange }: Props) {
  const { colors } = useTheme();
  // iOS: the ScrollView insets itself for the keyboard; Android: the view shrinks above it (see below).
  const body = scroll ? (
    <ScrollView
      ref={scrollRef}
      testID="screen-scroll"
      contentContainerStyle={styles.grow}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      onContentSizeChange={onContentSizeChange}>
      <DismissKeyboard testID="screen-content" style={[styles.content, styles.scrollContent]}>
        {children}
      </DismissKeyboard>
    </ScrollView>
  ) : (
    <DismissKeyboard testID="screen-content" style={[styles.content, styles.fill]}>
      {children}
    </DismissKeyboard>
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
  scrollContent: { paddingBottom: space.xxl },
  grow: { flexGrow: 1 },
  fill: { flex: 1 },
});
