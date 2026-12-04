import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';

export default function Onboarding() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <Screen>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>
        {t('onboarding.title')}
      </Text>
      <Text style={{ color: colors.textMuted }}>{t('onboarding.intro')}</Text>
      <Button title={t('onboarding.createPension')} onPress={() => router.push('/onboarding/create')} />
      <Button title={t('onboarding.haveCode')} variant="secondary" onPress={() => router.push('/onboarding/join')} />
    </Screen>
  );
}
