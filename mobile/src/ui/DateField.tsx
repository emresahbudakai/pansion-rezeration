import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { formatDay } from '@/stays/dates';
import { useTheme } from '@/theme/useTheme';

type Props = {
  label: string;
  value: string; // 'YYYY-MM-DD'
  onChange: (day: string) => void;
  minimumDay?: string;
  disabled?: boolean;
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

export function DateField({ label, value, onChange, minimumDay, disabled = false }: Props) {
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
    <View style={styles.wrapper}>
      <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${formatDay(value)}`}
        accessibilityHint={t('stays.dateFieldHint')}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={show}
        style={[styles.field, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[styles.value, { color: colors.text }]}>{formatDay(value)}</Text>
      </Pressable>
      {open && Platform.OS !== 'android' ? (
        <DateTimePicker
          mode="date"
          display="inline"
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
  wrapper: { gap: 4 },
  label: { fontSize: 14 },
  field: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  value: { fontSize: 16 },
});
