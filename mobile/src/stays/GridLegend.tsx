import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { FILL } from '@/ui/StatusBadge';
import { radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { kindStyle, type StayKind } from './visual';

const KINDS: StayKind[] = ['confirmed', 'checkedIn', 'option', 'overdue', 'checkedOut'];

/** What the bar colours and symbols mean: the five stay states the grid shows, plus "not paid". */
export function GridLegend() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const unpaid = colors.status.unpaid;
  return (
    <View testID="grid-legend" accessibilityLabel={t('occupancy.legend')} style={styles.legend}>
      {KINDS.map((kind) => {
        const style = kindStyle(kind, colors);
        const { fill } = colors.status[FILL[kind]];
        const swatch = style.dashed
          ? { borderWidth: 1, borderStyle: 'dashed' as const, borderColor: style.color }
          : style.striped
            ? { backgroundColor: fill, borderWidth: 1, borderColor: style.color }
            : { backgroundColor: fill };
        // The checked-out bar has no symbol: its dashed edge is the signal.
        const label = style.dashed ? t(`stays.kind.${kind}`) : `${style.icon} ${t(`stays.kind.${kind}`)}`;
        return <Item key={kind} swatch={swatch} label={label} />;
      })}
      <Item swatch={{ backgroundColor: unpaid.fill }} label={`${unpaid.icon} ${t('occupancy.legendUnpaid')}`} />
    </View>
  );
}

function Item({ swatch, label }: { swatch: object; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.item}>
      <View style={[styles.swatch, swatch]} />
      <Text style={[type.caption, { color: colors.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md, rowGap: space.sm, paddingTop: space.md },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  swatch: { width: 14, height: 10, borderRadius: radius.sm / 2 },
});
