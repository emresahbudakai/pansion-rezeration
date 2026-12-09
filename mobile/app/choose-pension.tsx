import { useNavigation, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSession } from '@/session/SessionProvider';
import { space } from '@/theme/tokens';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';

export default function ChoosePension() {
  const { t } = useTranslation();
  const router = useRouter();
  const navigation = useNavigation();
  const { me, selectPension } = useSession();

  return (
    <Screen scroll>
      {/* With somewhere to go back to, the native header (root layout) shows this title instead. */}
      {navigation.canGoBack() ? null : <ScreenHeader title={t('pension.choose')} />}
      <View style={styles.rows}>
        {me?.memberships.map((m) => (
          <ListRow
            key={m.pensionId}
            title={m.pensionName}
            subtitle={t(`roles.${m.role}`)}
            onPress={async () => {
              await selectPension(m.pensionId);
              router.replace('/occupancy');
            }}
          />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  rows: { gap: space.sm },
});
