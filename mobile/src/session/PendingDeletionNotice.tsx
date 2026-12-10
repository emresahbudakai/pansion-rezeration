import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { formatFullDate } from '@/stays/dates';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';

import { useSession, type PendingDeletion } from './SessionProvider';

/** In place of the sign-in form: the account is held for deletion and can still be brought back. */
export function PendingDeletionNotice({ pending }: { pending: PendingDeletion }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { restoreAccount, dismissPendingDeletion } = useSession();
  const restore = useMutation({ mutationFn: restoreAccount });
  return (
    <Screen scroll>
      <View style={styles.top}>
        <ScreenHeader title={t('deleteAccount.pendingTitle')} />
      </View>
      <Text style={[type.body, { color: colors.text }]}>
        {t('deleteAccount.pendingMessage', { pensions: pending.pensionNames.join(', '), date: formatFullDate(pending.purgeAfter) })}
      </Text>
      <Text style={[type.body, { color: colors.textMuted }]}>{t('deleteAccount.pendingRestore')}</Text>
      {restore.isError ? <ErrorText message={errorMessage(restore.error, t)} /> : null}
      <Button title={t('deleteAccount.restore')} fullWidth loading={restore.isPending} onPress={() => restore.mutate()} />
      <Button
        title={t('settings.signOut')}
        variant="secondary"
        fullWidth
        disabled={restore.isPending}
        onPress={() => void dismissPendingDeletion()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { marginTop: space.xl },
});
