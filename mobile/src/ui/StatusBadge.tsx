import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { kindStyle, type StayKind } from '@/stays/visual';
import { useTheme } from '@/theme/useTheme';

/** Status as colour + icon + text label, so colour is never the only signal. */
export function StatusBadge({ kind }: { kind: StayKind }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const style = kindStyle(kind, colors);
  const label = t(`stays.kind.${kind}`);
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[styles.badge, { borderColor: style.color, borderStyle: style.dashed ? 'dashed' : 'solid' }]}>
      {style.icon ? (
        <Text importantForAccessibility="no" style={[styles.text, { color: style.color }]}>
          {style.icon}
        </Text>
      ) : null}
      <Text style={[styles.text, { color: style.color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  text: { fontSize: 13, fontWeight: '600' },
});
