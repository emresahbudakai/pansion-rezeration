import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import type { Problem } from '@/api/errors';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';

type Stays = NonNullable<Problem['stays']>;

/** `2026-12-04` → `04.12.2026` */
function dayMonthYear(iso: string) {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

export function StayList({ stays }: { stays: Stays }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      {stays.map((s) => (
        <Text key={s.stayId} style={[type.body, { color: colors.text }]}>
          {t('settings.stayLine', { date: dayMonthYear(s.checkIn), count: s.guestCount })}
        </Text>
      ))}
    </View>
  );
}
