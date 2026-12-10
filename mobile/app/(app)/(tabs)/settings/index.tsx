import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useCan, useSession } from '@/session/SessionProvider';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { SectionHeader } from '@/ui/SectionHeader';

// Task 9 adds the Personal and Team sections. Owner-only rows are hidden for others (display only;
// the backend decides).
export default function Settings() {
  const { t } = useTranslation();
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
  const row = (title: string, href: '/settings/pension' | '/settings/rooms' | '/settings/team' | '/settings/personal') => (
    <ListRow title={title} onPress={() => router.push(href)} right={<Icon name="chevronRight" />} />
  );
  return (
    <Screen scroll>
      <ScreenHeader
        title={me?.name ?? ''}
        overline={activeMembership ? `${activeMembership.pensionName} · ${t(`roles.${activeMembership.role}`)}` : undefined}
      />
      {manage ? (
        <View style={styles.section}>
          <SectionHeader title={t('settings.sectionManage')} />
          {row(t('settings.pension'), '/settings/pension')}
          {row(t('settings.rooms'), '/settings/rooms')}
        </View>
      ) : null}
      <View style={styles.section}>
        <SectionHeader title={t('settings.sectionAccount')} />
        {row(t('settings.team'), '/settings/team')}
        {row(t('settings.personal'), '/settings/personal')}
      </View>
      <Button title={t('settings.signOut')} variant="secondary" fullWidth loading={signingOut} onPress={onSignOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
});
