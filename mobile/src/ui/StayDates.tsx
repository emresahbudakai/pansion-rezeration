import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { addDays, nightsBetween } from '@/stays/dates';
import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { DateField } from './DateField';
import { Stepper } from './Stepper';

const CHIPS = [1, 2, 3, 5, 7, 10];

type Props = {
  checkIn: string; // 'YYYY-MM-DD'
  checkOut: string;
  onCheckIn: (day: string) => void;
  /** Also called when a check-out day is picked: the stay is always "arrival + nights". */
  onNights: (nights: number) => void;
  max: number;
  minimumCheckIn?: string;
  /** Default to "Geliş" / "Çıkış"; a room with its own dates names itself. */
  checkInLabel?: string;
  checkOutLabel?: string;
};

/** A stay's dates in one box: arrival | nights − / + | departure, and the usual night counts in a strip under them. */
export function StayDates({ checkIn, checkOut, onCheckIn, onNights, max, minimumCheckIn, checkInLabel, checkOutLabel }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const nights = nightsBetween(checkIn, checkOut);

  return (
    <View testID="stay-dates" style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.dates}>
        <View style={styles.side}>
          <DateField plain label={checkInLabel ?? t('stays.checkIn')} value={checkIn} minimumDay={minimumCheckIn} onChange={onCheckIn} />
        </View>
        <Stepper
          compact
          value={nights}
          min={1}
          max={max}
          onChange={onNights}
          label={t('stays.nights', { count: nights })}
          format={(n) => t('stays.nights', { count: n })}
        />
        <View style={styles.side}>
          <DateField
            plain
            alignRight
            label={checkOutLabel ?? t('stays.checkOut')}
            value={checkOut}
            minimumDay={addDays(checkIn, 1)}
            onChange={(day) => onNights(Math.max(1, nightsBetween(checkIn, day)))}
          />
        </View>
      </View>
      <View style={[styles.strip, { backgroundColor: colors.surfaceAlt }]}>
        {CHIPS.filter((n) => n <= max).map((n) => {
          const selected = n === nights;
          return (
            <Pressable
              key={n}
              accessibilityRole="button"
              accessibilityLabel={t('inputs.nightsChip', { count: n })}
              accessibilityState={{ selected }}
              onPress={() => onNights(n)}
              style={[styles.chip, selected && { backgroundColor: colors.primary }]}>
              <Text style={[type.bodyStrong, { color: selected ? colors.onPrimary : colors.text }]}>{n}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radius.lg, padding: space.md, gap: space.md },
  dates: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  side: { flex: 1 },
  // Always one row: the chips share the width.
  strip: { flexDirection: 'row', borderRadius: radius.md },
  chip: { flex: 1, minHeight: hit.min, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
