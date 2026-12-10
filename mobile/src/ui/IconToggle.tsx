import { Pressable, StyleSheet, View } from 'react-native';

import { hit, radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Icon, type IconName } from './Icon';

type Option<K extends string> = { key: K; icon: IconName; label: string };
type Props<K extends string> = { options: Option<K>[]; value: K; onChange: (key: K) => void; accessibilityLabel: string };

/** A small icon-only switch between views for a header's right slot; the picked icon sits on a filled square. */
export function IconToggle<K extends string>({ options, value, onChange, accessibilityLabel }: Props<K>) {
  const { colors } = useTheme();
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
            style={styles.touch}>
            <View style={[styles.square, selected && { backgroundColor: colors.primary }]}>
              <Icon name={o.icon} size={18} color={selected ? colors.onPrimary : colors.textMuted} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radius.md },
  touch: { width: hit.min, height: hit.min, padding: space.xs },
  square: { flex: 1, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
});
