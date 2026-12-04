import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { useTheme } from '@/theme/useTheme';
import { Screen } from '@/ui/Screen';

// Placeholder until the new-booking form (Plan 5, Task 6).
export default function NewStay() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Screen>
      <Text style={{ color: colors.text }}>{t('common.comingSoon')}</Text>
    </Screen>
  );
}
