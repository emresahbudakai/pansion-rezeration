import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { useTheme } from '@/theme/useTheme';
import { Screen } from '@/ui/Screen';

// Minimal for now; Task 10 adds the store link.
export default function UpdateRequired() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <Screen>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>
        {t('update.title')}
      </Text>
      <Text style={{ color: colors.text }}>{t('update.message')}</Text>
    </Screen>
  );
}
