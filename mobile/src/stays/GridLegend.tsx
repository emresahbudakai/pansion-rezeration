import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { barLook, Stripes } from './barLook';
import type { StayKind } from './visual';

/** What the bars mean: a small copy of each kind's bar, with its symbol inside, and the kind's name. */
export function GridLegend({ kinds }: { kinds: StayKind[] }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View testID="grid-legend" style={styles.legend}>
      {kinds.map((kind) => {
        const look = barLook(kind, colors);
        return (
          <View key={kind} style={styles.item}>
            <View testID={`legend-${kind}`} importantForAccessibility="no-hide-descendants" style={[styles.swatch, look.box]}>
              {look.striped ? <Stripes color={look.textColor} /> : null}
              {look.icon ? (
                <Text maxFontSizeMultiplier={1} style={[type.small, { color: look.textColor }]}>
                  {look.icon}
                </Text>
              ) : null}
            </View>
            <Text style={[type.caption, { color: colors.text }]}>{t(`stays.kind.${kind}`)}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md, rowGap: space.sm, paddingTop: space.md },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  swatch: { width: 28, height: 20, borderRadius: radius.sm / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
