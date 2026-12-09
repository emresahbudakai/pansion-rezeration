import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { hit, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

import { ErrorText } from './ErrorText';

type Props = {
  label: string;
  value: string; // 'HH:mm'
  onChange: (value: string) => void;
  error?: string;
};

// The picker speaks device-local Date, and we only read back the local hour/minute we put in. Use today's date:
// a fixed historic date (2000-01-01) has a different UTC offset in Turkey, which shifted the time by an hour on Android.
export function timeToPickerDate(time: string): Date {
  const [h, m] = time.split(':').map(Number);
  const date = new Date();
  date.setHours(h, m, 0, 0);
  return date;
}

export function pickerDateToTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function TimeField({ label, value, onChange, error }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const borderColor = error ? colors.danger : open ? colors.primary : colors.border;

  function show() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        mode: 'time',
        is24Hour: true,
        value: timeToPickerDate(value),
        onValueChange: (_event, date) => onChange(pickerDateToTime(date)),
      });
    } else {
      setOpen((o) => !o);
    }
  }

  return (
    <View style={styles.wrapper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        accessibilityHint={t('inputs.timeFieldHint')}
        onPress={show}
        style={[styles.field, { backgroundColor: colors.surface, borderColor, borderWidth: error || open ? 1.5 : 1 }]}>
        <Text style={[type.caption, { color: error ? colors.danger : open ? colors.primary : colors.textMuted }]}>{label}</Text>
        <Text style={[type.body, { color: colors.text }]}>{value}</Text>
      </Pressable>
      {error ? <ErrorText message={error} /> : null}
      {open && Platform.OS !== 'android' ? (
        <DateTimePicker
          mode="time"
          display="spinner"
          is24Hour
          locale="tr-TR"
          value={timeToPickerDate(value)}
          onValueChange={(_event, date) => onChange(pickerDateToTime(date))}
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
  wrapper: { gap: space.xs },
});
