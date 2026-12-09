import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { ErrorText } from './ErrorText';

type Props = TextInputProps & {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
  /** Small badge on the right inside the box (e.g. "3. gelişi"). */
  trailing?: ReactNode;
};

/** The label sits inside the box as a caption above the value; a tap anywhere in the box focuses the input. */
export function TextField({ label, value, onChangeText, error, trailing, style, onFocus, onBlur, ...rest }: Props) {
  const { colors } = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.primary : colors.border;
  const labelColor = error ? colors.danger : focused ? colors.primary : colors.textMuted;

  return (
    <View style={styles.wrapper}>
      <Pressable
        testID="text-field-box"
        accessible={false}
        onPress={() => input.current?.focus()}
        style={[
          styles.box,
          { backgroundColor: colors.surface, borderColor, borderWidth: focused || error ? 1.5 : 1 },
        ]}>
        <View style={styles.texts}>
          <Text style={[type.caption, { color: labelColor }]}>{label}</Text>
          <TextInput
            ref={input}
            accessibilityLabel={label}
            placeholderTextColor={colors.textMuted}
            {...rest}
            value={value}
            onChangeText={onChangeText}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            style={[styles.input, { color: colors.text }, style]}
          />
        </View>
        {trailing}
      </Pressable>
      {error ? <ErrorText message={error} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: space.xs },
  box: {
    minHeight: hit.min,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  texts: { flex: 1 },
  input: { ...type.body, padding: 0 },
});
