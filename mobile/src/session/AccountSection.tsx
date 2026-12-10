import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { errorMessage } from '@/api/errors';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { useConfirm } from '@/ui/Dialog';
import { ErrorText } from '@/ui/ErrorText';
import { SectionHeader } from '@/ui/SectionHeader';

import { useSession } from './SessionProvider';

/** Sign out and delete the account: in the personal settings, and on the welcome screen for someone without a pension. */
export function AccountSection() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const router = useRouter();
  const { me, refreshMe, signOut, deleteAccount } = useSession();
  const memberships = me?.memberships ?? [];

  // 'always': offline, a mutation would otherwise wait for the network, and signing out must work without it.
  const leaveApp = useMutation({ mutationFn: signOut, networkMode: 'always' });
  const remove = useMutation({ mutationFn: () => deleteAccount([]), onError: () => refreshMe().catch(() => {}) });

  // An owner loses the pension too: that gets its own page. Everyone else confirms here.
  const onDeleteAccount = () => {
    if (memberships.some((m) => m.role === 'OWNER')) {
      router.push('/settings/delete-account');
      return;
    }
    void confirm({
      title: t('deleteAccount.confirmTitle'),
      message: t(memberships.length > 0 ? 'deleteAccount.confirmMessage' : 'deleteAccount.confirmMessageNoPension'),
      confirmLabel: t('deleteAccount.title'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    }).then((yes) => {
      if (yes) remove.mutate();
    });
  };

  return (
    <View style={styles.section}>
      <SectionHeader title={t('personal.account')} />
      <Button title={t('settings.signOut')} variant="secondary" fullWidth loading={leaveApp.isPending} onPress={() => leaveApp.mutate()} />
      <Button title={t('deleteAccount.title')} variant="danger" fullWidth loading={remove.isPending} onPress={onDeleteAccount} />
      {remove.isError ? <ErrorText message={errorMessage(remove.error, t)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
});
