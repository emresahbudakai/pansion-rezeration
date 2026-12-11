import { Pressable, StyleSheet, Text, View } from 'react-native';

import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Icon, type IconName } from './Icon';

type Option<K extends string> = { key: K; icon: IconName; label: string };
type Props<K extends string> = {
  options: Option<K>[];
  value: K;
  onChange: (key: K) => void;
  accessibilityLabel: string;
  /** A text button in the same box, before the icons (e.g. Bugün). */
  action?: { title: string; onPress: () => void };
};

/** A small icon-only switch between views for a header's right slot; the picked icon sits on a filled square. */
export function IconToggle<K extends string>({ options, value, onChange, accessibilityLabel, action }: Props<K>) {
  const { colors } = useTheme();
  return (
    <View testID="icon-toggle" style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
      {action ? (
        <Pressable accessibilityRole="button" accessibilityLabel={action.title} onPress={action.onPress} style={styles.action}>
          <Text style={[type.bodyStrong, { color: colors.primary }]}>{action.title}</Text>
        </Pressable>
      ) : null}
      <View accessibilityRole="tablist" accessibilityLabel={accessibilityLabel} style={styles.tabs}>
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
              <View testID={selected ? 'icon-toggle-picked' : undefined} style={[styles.square, selected && { backgroundColor: colors.primary }]}>
                <Icon name={o.icon} size={18} color={selected ? colors.onPrimary : colors.textMuted} />
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radius.lg },
  tabs: { flexDirection: 'row' },
  action: { minHeight: hit.min, justifyContent: 'center', paddingLeft: space.md, paddingRight: space.sm },
  touch: { width: hit.min, height: hit.min, padding: space.xs },
  // The track's corner less the padding between them: the two curves run side by side.
  square: { flex: 1, borderRadius: radius.lg - space.xs, alignItems: 'center', justifyContent: 'center' },
});
