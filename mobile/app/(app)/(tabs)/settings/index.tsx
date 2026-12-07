import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { useCan, useSession } from '@/session/SessionProvider';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';

// Task 9 adds the Personal and Team sections. Owner-only rows are hidden for others (display only;
// the backend decides).
export default function Settings() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { manage } = useCan();
  const { me, activeMembership, signOut } = useSession();
  const [signingOut, setSigningOut] = useState(false);
  // A second tap while signing out must not run signOut twice.
  const onSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
    } finally {
      setSigningOut(false);
    }
  };
  return (
    <Screen scroll>
      <Text style={{ color: colors.text, fontSize: 18, fontWeight: '600' }}>{me?.name}</Text>
      {activeMembership ? (
        <Text style={{ color: colors.textMuted }}>
          {`${activeMembership.pensionName} · ${t(`roles.${activeMembership.role}`)}`}
        </Text>
      ) : null}
      {manage ? (
        <View>
          <ListRow title={t('settings.pension')} onPress={() => router.push('/settings/pension')} />
          <ListRow title={t('settings.rooms')} onPress={() => router.push('/settings/rooms')} />
        </View>
      ) : null}
      <View>
        <ListRow title={t('settings.team')} onPress={() => router.push('/settings/team')} />
        <ListRow title={t('settings.personal')} onPress={() => router.push('/settings/personal')} />
      </View>
      <Button title={t('settings.signOut')} variant="secondary" loading={signingOut} onPress={onSignOut} />
    </Screen>
  );
}
