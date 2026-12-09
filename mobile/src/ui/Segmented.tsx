import { Pressable, StyleSheet, Text, View } from 'react-native';

import { elevation, hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Option = { key: string; label: string };
type Props = { options: Option[]; value: string; onChange: (key: string) => void; accessibilityLabel?: string };

export function Segmented({ options, value, onChange, accessibilityLabel }: Props) {
  const { colors, scheme } = useTheme();
  // Light lifts the selected pill with a shadow; dark (no visible shadow) with a border.
  const lift = scheme === 'dark' ? { borderWidth: 1, borderColor: colors.border } : elevation(colors);
  return (
    <View accessibilityRole="tablist" accessibilityLabel={accessibilityLabel} style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityLabel={o.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(o.key)}
            style={[styles.option, selected && [{ backgroundColor: colors.surface }, lift]]}>
            <Text style={[selected ? type.bodyStrong : type.body, styles.text, { color: selected ? colors.text : colors.textMuted }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radius.md, padding: space.xs },
  option: {
    flex: 1,
    minHeight: hit.min,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.sm,
  },
  text: { textAlign: 'center' },
});
