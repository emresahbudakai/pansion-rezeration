import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { useTheme } from '@/theme/useTheme';
import { Screen } from '@/ui/Screen';

// Geçici açılış ekranı; Task 5+ yönlendirmeyle değişir.
export default function Index() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Screen>
      <Text style={{ color: colors.text }}>{t('app.name')}</Text>
    </Screen>
  );
}
