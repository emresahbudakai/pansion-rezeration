import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { useTheme } from '@/theme/useTheme';
import { Screen } from '@/ui/Screen';

// Placeholder until Plan 5. `section` (arrivals | departures) comes from notification taps; for now it is only shown.
export default function Today() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { section } = useLocalSearchParams<{ section?: string }>();
  return (
    <Screen>
      {section === 'arrivals' || section === 'departures' ? (
        <Text style={{ color: colors.text, fontWeight: '600' }}>{t(`today.${section}`)}</Text>
      ) : null}
      <Text style={{ color: colors.text }}>{t('common.comingSoon')}</Text>
    </Screen>
  );
}
