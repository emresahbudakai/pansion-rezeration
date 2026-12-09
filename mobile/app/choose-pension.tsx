import { useNavigation, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSession } from '@/session/SessionProvider';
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
    </Screen>
  );
}
