import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { useSession } from '@/session/SessionProvider';
import { useTheme } from '@/theme/useTheme';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';

export default function ChoosePension() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { me, selectPension } = useSession();

  return (
    <Screen scroll>
      <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>
        {t('pension.choose')}
      </Text>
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
