import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { ActionBar } from '@/ui/ActionBar';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';

export default function Onboarding() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <Screen
      bar={
        <ActionBar>
          <Button title={t('onboarding.createPension')} fullWidth onPress={() => router.push('/onboarding/create')} />
          <Button title={t('onboarding.haveCode')} variant="secondary" fullWidth onPress={() => router.push('/onboarding/join')} />
        </ActionBar>
      }>
      <ScreenHeader title={t('onboarding.title')} />
      <Text style={[type.body, { color: colors.textMuted }]}>{t('onboarding.intro')}</Text>
    </Screen>
  );
}
