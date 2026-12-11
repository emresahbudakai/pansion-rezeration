import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, type TextInputProps } from 'react-native';

import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Icon } from './Icon';
import { IconButton } from './IconButton';

type Props = Omit<TextInputProps, 'style'> & { label: string; clearLabel: string; value: string; onChangeText: (text: string) => void };

/** One-line search box: the glass on the left, a cross on the right once something is typed. */
export function SearchField({ label, clearLabel, value, onChangeText, onFocus, onBlur, ...rest }: Props) {
  const { colors } = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessible={false}
      onPress={() => input.current?.focus()}
      style={[styles.box, { backgroundColor: colors.surface, borderColor: focused ? colors.primary : colors.border }]}>
      <Icon name="search" color={colors.textMuted} />
      <TextInput
        ref={input}
        accessibilityLabel={label}
        placeholderTextColor={colors.textMuted}
        autoCorrect={false}
        returnKeyType="search"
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
        style={[styles.input, { color: colors.text }]}
      />
      {value !== '' ? <IconButton icon="close" accessibilityLabel={clearLabel} onPress={() => onChangeText('')} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { minHeight: hit.min + space.xs, flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: 1.5, borderRadius: radius.md, paddingLeft: space.md },
  input: { ...type.body, flex: 1, minHeight: hit.min, padding: 0 },
});
