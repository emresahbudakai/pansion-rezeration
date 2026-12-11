import { Pressable, StyleSheet, View } from 'react-native';

import { hit, radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Icon, type IconName } from './Icon';

type Option<K extends string> = { key: K; icon: IconName; label: string };
type Props<K extends string> = {
  options: Option<K>[];
  value: K;
  onChange: (key: K) => void;
  accessibilityLabel: string;
  /** A button in the same box, before the views (e.g. Bugün); a thin line keeps it apart from them. */
  action?: { icon: IconName; label: string; onPress: () => void };
};

// The box is drawn 40 dp high inside a 44 dp touch area (Android ignores hitSlop past the parent's bounds).
const SIZE = 40;
const INSET = (hit.min - SIZE) / 2;

/** A small icon-only switch between views for a header's right slot; the picked icon sits on a filled square. */
export function IconToggle<K extends string>({ options, value, onChange, accessibilityLabel, action }: Props<K>) {
  const { colors } = useTheme();
  return (
    <View testID="icon-toggle" style={styles.row}>
      <View testID="icon-toggle-box" style={[styles.box, { backgroundColor: colors.surfaceAlt }]} />
      {action ? (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel={action.label} onPress={action.onPress} style={styles.touch}>
            {/* Filled while the finger is on it, like the picked view. */}
            {({ pressed }) => (
              <View collapsable={false} testID="icon-toggle-action" style={[styles.square, pressed && { backgroundColor: colors.primary }]}>
                <Icon name={action.icon} size={18} color={pressed ? colors.onPrimary : colors.primary} />
              </View>
            )}
          </Pressable>
          <View style={[styles.divider, { backgroundColor: colors.textMuted }]} />
        </>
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
              {/* Not collapsable: Android drops a view without a background, and when the background comes later it
                  builds the view from that change alone, without the rounded corners. */}
              <View
                collapsable={false}
                testID={selected ? 'icon-toggle-picked' : undefined}
                style={[styles.square, selected && { backgroundColor: colors.primary }]}>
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
  row: { flexDirection: 'row', alignItems: 'center' },
  box: { position: 'absolute', top: INSET, bottom: INSET, left: 0, right: 0, borderRadius: radius.lg },
  tabs: { flexDirection: 'row' },
  divider: { width: 1, height: SIZE / 2, opacity: 0.4 },
  touch: { width: SIZE, height: hit.min, paddingHorizontal: space.xs, paddingVertical: space.xs + INSET },
  // The box's corner less the padding between them: the two curves run side by side.
  square: { flex: 1, borderRadius: radius.lg - space.xs, alignItems: 'center', justifyContent: 'center' },
});
