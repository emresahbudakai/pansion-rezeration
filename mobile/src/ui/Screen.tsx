import { HeaderShownContext } from 'expo-router/react-navigation';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { useContext, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Keyboard, Pressable, StyleSheet, View, type ScrollView, type StyleProp, type ViewStyle } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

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
  /** Pinned at the bottom (inside the safe area), outside the content (only for transient things like an undo bar). */
  overlay?: ReactNode;
  /** For a scroll screen that brings something into view (e.g. a notice at the end). */
  scrollRef?: Ref<ComponentRef<typeof ScrollView>>;
  onContentSizeChange?: (width: number, height: number) => void;
};

/** The one scaffold for every screen: optional scroll that keeps the focused field above the keyboard. Buttons live at the end of the content. */
export function Screen({ children, scroll = false, overlay, scrollRef, onContentSizeChange }: Props) {
  const { colors } = useTheme();
  // The header and the tab bar already keep clear of the system bars: padding for those again leaves an empty strip.
  const underHeader = useContext(HeaderShownContext);
  const aboveTabBar = useContext(BottomTabBarHeightContext) !== undefined;
  const edges: Edge[] = ['left', 'right'];
  if (!underHeader) edges.push('top');
  if (!aboveTabBar) edges.push('bottom');
  return (
    <SafeAreaView testID="screen" edges={edges} style={[styles.root, { backgroundColor: colors.background }]}>
      {scroll ? (
        <KeyboardAwareScrollView
          ref={scrollRef as Ref<never>}
          testID="screen-scroll"
          contentContainerStyle={styles.grow}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          bottomOffset={space.xl}
          onContentSizeChange={onContentSizeChange}>
          <DismissKeyboard testID="screen-content" style={[styles.content, styles.scrollContent, underHeader && styles.underHeader]}>
            {children}
          </DismissKeyboard>
        </KeyboardAwareScrollView>
      ) : (
        <DismissKeyboard testID="screen-content" style={[styles.content, styles.fill, underHeader && styles.underHeader]}>
          {children}
        </DismissKeyboard>
      )}
      {overlay ? (
        <View testID="screen-overlay" pointerEvents="box-none" style={styles.overlay}>
          {overlay}
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { padding: space.lg, gap: space.md },
  scrollContent: { paddingBottom: space.xxl },
  // The header's own height already leaves space under its title.
  underHeader: { paddingTop: space.xs },
  grow: { flexGrow: 1 },
  fill: { flex: 1 },
  overlay: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
