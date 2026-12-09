import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { addDays, formatDayLong } from '@/stays/dates';
import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { Stepper } from './Stepper';

const CHIPS = [1, 2, 3, 5, 7, 10];

type Props = {
  checkIn: string; // 'YYYY-MM-DD'
  nights: number;
  onChange: (nights: number) => void;
  max: number;
};

export function NightsPicker({ checkIn, nights, onChange, max }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <View style={styles.wrapper}>
      <View style={styles.chips}>
        {CHIPS.filter((n) => n <= max).map((n) => {
          const selected = n === nights;
          return (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onChange(n)}
              style={[
                styles.chip,
                selected
                  ? { backgroundColor: colors.primary, borderColor: colors.primary }
                  : { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[type.bodyStrong, { color: selected ? colors.onPrimary : colors.text }]}>
                {n === 1 ? t('inputs.nightsChip', { count: 1 }) : String(n)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Stepper
        value={nights}
        min={1}
        max={max}
        onChange={onChange}
        label={t('stays.nights', { count: nights })}
        format={(n) => t('stays.nights', { count: n })}
      />
      <Text style={[type.caption, { color: colors.textMuted }]}>
        {t('inputs.checkoutLine', { date: formatDayLong(addDays(checkIn, nights)) })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    minWidth: hit.min,
    minHeight: hit.min,
    paddingHorizontal: space.md,
    borderWidth: 1,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
