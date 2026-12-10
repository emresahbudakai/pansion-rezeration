import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { formatDay, formatDayMonth, formatWeekdayLong } from '@/stays/dates';
import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Props = {
  label: string;
  value: string; // 'YYYY-MM-DD'
  onChange: (day: string) => void;
  minimumDay?: string;
  disabled?: boolean;
  /** Without a box of its own, for use inside one (StayDates): label, big day and month, weekday. */
  plain?: boolean;
  alignRight?: boolean;
};

// The native picker speaks Date in device-local time. We only ever read back the local
// year/month/day we put in (noon, so DST shifts cannot change the day), so the device zone never leaks into the value.
function dayToPickerDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

function pickerDateToDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function DateField({ label, value, onChange, minimumDay, disabled = false, plain = false, alignRight = false }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const minimumDate = minimumDay ? dayToPickerDate(minimumDay) : undefined;

  function show() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        mode: 'date',
        value: dayToPickerDate(value),
        minimumDate,
        onValueChange: (_event, date) => onChange(pickerDateToDay(date)),
      });
    } else {
      setOpen((o) => !o);
    }
  }

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatDay(value)}`}
        accessibilityHint={t('stays.dateFieldHint')}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={show}
        style={plain ? [styles.plain, disabled && styles.inactive] : [styles.field, { backgroundColor: colors.surface, borderColor: open ? colors.primary : colors.border, borderWidth: open ? 1.5 : 1 }, disabled && styles.inactive]}>
        <Text style={[type.caption, alignRight && styles.right, { color: open ? colors.primary : colors.textMuted }]}>{label}</Text>
        {plain ? (
          <>
            <Text style={[type.heading, alignRight && styles.right, { color: colors.primary }]}>{formatDayMonth(value)}</Text>
            <Text style={[type.caption, alignRight && styles.right, { color: colors.textMuted }]}>{formatWeekdayLong(value)}</Text>
          </>
        ) : (
          <Text style={[type.body, { color: colors.text }]}>{formatDay(value)}</Text>
        )}
      </Pressable>
      {open && Platform.OS !== 'android' ? (
        <DateTimePicker
          mode="date"
          display={plain ? 'compact' : 'inline'}
          locale="tr-TR"
          value={dayToPickerDate(value)}
          minimumDate={minimumDate}
          onValueChange={(_event, date) => {
            onChange(pickerDateToDay(date));
            setOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: hit.min,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    justifyContent: 'center',
  },
  plain: { minHeight: hit.min, justifyContent: 'center' },
  right: { textAlign: 'right' },
  inactive: { opacity: 0.45 },
});
