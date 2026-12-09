import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Palette } from '@/theme/colors';
import { kindStyle, type StayKind } from '@/stays/visual';
import { radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

// Which palette status carries the pill colours of each kind.
export const FILL: Record<StayKind, keyof Palette['status']> = {
  option: 'option',
  optionExpired: 'attention',
  confirmed: 'confirmed',
  overdue: 'attention',
  checkedIn: 'checkedIn',
  checkedOut: 'checkedOut',
  cancelled: 'checkedOut',
};

/** Status as a filled pill with icon + text label, so colour is never the only signal. */
export function StatusBadge({ kind }: { kind: StayKind }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const style = kindStyle(kind, colors);
  const { fill, onFill } = colors.status[FILL[kind]];
  const label = t(`stays.kind.${kind}`);
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[
        styles.badge,
        { backgroundColor: fill },
        style.dashed && { borderWidth: 1, borderStyle: 'dashed', borderColor: onFill },
      ]}>
      {style.icon ? (
        <Text importantForAccessibility="no" style={[type.small, { color: onFill }]}>
          {style.icon}
        </Text>
      ) : null}
      <Text style={[type.small, { color: onFill }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space.xs,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
});
