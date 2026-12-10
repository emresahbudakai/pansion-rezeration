import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { AccountSection } from '@/session/AccountSection';
import { space, type } from '@/theme/tokens';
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
    <Screen scroll>
      <ScreenHeader title={t('onboarding.title')} />
      <Text style={[type.body, { color: colors.textMuted }]}>{t('onboarding.intro')}</Text>
      <ActionBar>
        <Button title={t('onboarding.createPension')} fullWidth onPress={() => router.push('/onboarding/create')} />
        <Button title={t('onboarding.haveCode')} variant="secondary" fullWidth onPress={() => router.push('/onboarding/join')} />
      </ActionBar>
      <View style={styles.account}>
        <AccountSection />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Set apart from the two ways to start.
  account: { marginTop: space.xl },
});
