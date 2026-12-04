import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { useSession } from '@/session/SessionProvider';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';

// Minimal: who is signed in, which pension and role, and sign out. Task 9 completes it.
export default function Settings() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { me, activeMembership, signOut } = useSession();
  return (
    <Screen>
      <Text style={{ color: colors.text, fontSize: 18, fontWeight: '600' }}>{me?.name}</Text>
      {activeMembership ? (
        <Text style={{ color: colors.textMuted }}>
          {`${activeMembership.pensionName} · ${t(`roles.${activeMembership.role}`)}`}
        </Text>
      ) : null}
      <Button title={t('settings.signOut')} variant="secondary" onPress={signOut} />
    </Screen>
  );
}
