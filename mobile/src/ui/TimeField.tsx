import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme } from '@/theme/useTheme';

type Props = {
  label: string;
  value: string; // 'HH:mm'
  onChange: (value: string) => void;
  error?: string;
};

// Same approach as DateField: the picker speaks device-local Date, and we only read back the local hour/minute we put in.
function timeToPickerDate(time: string): Date {
  const [h, m] = time.split(':').map(Number);
  return new Date(2000, 0, 1, h, m);
}

function pickerDateToTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function TimeField({ label, value, onChange, error }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);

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
      <Text style={[styles.label, { color: colors.textMuted }]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        accessibilityHint={t('inputs.timeFieldHint')}
        onPress={show}
        style={[styles.field, { backgroundColor: colors.surface, borderColor: error ? colors.danger : colors.border }]}>
        <Text style={[styles.value, { color: colors.text }]}>{value}</Text>
      </Pressable>
      {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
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
  error: { fontSize: 14 },
});
