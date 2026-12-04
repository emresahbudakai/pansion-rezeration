import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { useTheme } from '@/theme/useTheme';
import { Screen } from '@/ui/Screen';

// Placeholder until Plan 5 (stay detail).
export default function StayDetail() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Screen>
      <Text style={{ color: colors.text }}>{t('common.comingSoon')}</Text>
    </Screen>
  );
}
