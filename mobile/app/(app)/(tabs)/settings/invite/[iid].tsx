import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Share, StyleSheet, Text } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useSession } from '@/session/SessionProvider';
import { inviteDaysLeft } from '@/settings/inviteDays';
import { invitesQueryKey, pensionQueryKey } from '@/settings/keys';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { useConfirm } from '@/ui/Dialog';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';

/** One invite: who it is for, its code, and Paylaş / İptal et. The route param is the code itself. */
export default function Invite() {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { colors } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { iid } = useLocalSearchParams<{ iid: string }>();
  const { activePensionId } = useSession();
  const pensionId = activePensionId ?? '';

  const invites = useQuery({
    queryKey: invitesQueryKey(pensionId),
    queryFn: async () =>
      unwrap(await api.GET('/api/pensions/{pid}/invites', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '',
  });
  const pension = useQuery({
    queryKey: pensionQueryKey(pensionId),
    queryFn: async () =>
      unwrap(await api.GET('/api/pensions/{pid}', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '',
  });
  const invite = invites.data?.find((i) => i.code === iid);

  const revoke = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.DELETE('/api/pensions/{pid}/invites/{code}', {
          params: { path: { pid: pensionId, code: iid } },
        }),
      ),
    onSuccess: () => {
      // Leave first: awaiting the refetch would flash "davet bulunamadı" on this screen.
      router.back();
      void queryClient.invalidateQueries({ queryKey: invitesQueryKey(pensionId) });
    },
  });

  if (!invite) {
    return (
      <Screen>
        {invites.isError ? (
          <ErrorText message={errorMessage(invites.error, t)} />
        ) : (
          <Text style={[type.body, { color: colors.text }]}>
            {invites.data ? t('team.inviteNotFound') : t('common.loading')}
          </Text>
        )}
      </Screen>
    );
  }

  const confirmRevoke = () =>
    void confirm({
      title: t('team.revokeTitle'),
      message: t('team.revokeMessage', { code: invite.code }),
      confirmLabel: t('team.revoke'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    }).then((yes) => {
      if (yes) revoke.mutate();
    });

  // Shown in the pension's own timezone, not the phone's.
  const until = new Date(invite.expiresAt).toLocaleString('tr-TR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: pension.data?.timezone,
  });

  return (
    <Screen scroll>
      <Text accessibilityRole="header" style={[type.heading, { color: colors.text }]}>
        {invite.name ?? t('team.unnamed')}
      </Text>
      <Text style={[type.body, { color: colors.textMuted }]}>
        {invite.role === 'EDITOR' ? t('team.inviteRoleEditor') : t('team.inviteRoleViewer')}
      </Text>
      <Text selectable style={[type.code, styles.code, { color: colors.text }]}>
        {invite.code}
      </Text>
      <Text style={[type.body, { color: colors.textMuted }]}>
        {t('team.inviteUntil', { days: inviteDaysLeft(invite.expiresAt), date: until })}
      </Text>
      <Button
        title={t('team.share')}
        variant="secondary"
        fullWidth
        onPress={() =>
          void Share.share({
            message: t('team.inviteShareMessage', { pension: pension.data?.name ?? '', code: invite.code }),
          })
        }
      />
      <Button title={t('team.revoke')} variant="danger" fullWidth loading={revoke.isPending} onPress={confirmRevoke} />
      {revoke.isError ? <ErrorText message={errorMessage(revoke.error, t)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  code: { paddingVertical: space.lg },
});
