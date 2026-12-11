import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Option<K extends string> = { key: K; label: string; /** undefined: not known yet. */ value: number | undefined };
type Props<K extends string> = { options: Option<K>[]; value: K; onChange: (key: K) => void };

/** Tabs that carry their count: a number over its label. */
export function NumberTabs<K extends string>({ options, value, onChange }: Props<K>) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="tablist" style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityLabel={o.value === undefined ? o.label : `${o.label}, ${o.value}`}
            accessibilityState={{ selected }}
            onPress={() => onChange(o.key)}
            style={[styles.option, selected && { backgroundColor: colors.surface }]}>
            <Text style={[type.heading, { color: selected ? colors.primary : colors.text }]}>{o.value ?? '–'}</Text>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[type.caption, selected && styles.picked, { color: selected ? colors.text : colors.textMuted }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radius.lg, padding: space.xs },
  option: {
    flex: 1,
    minHeight: hit.min,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space.xs,
    paddingHorizontal: space.xs,
    borderRadius: radius.lg - space.xs,
  },
  picked: { fontWeight: type.small.fontWeight },
});
