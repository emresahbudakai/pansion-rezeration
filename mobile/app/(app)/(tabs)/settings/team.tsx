import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Share, Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useCan, useSession } from '@/session/SessionProvider';
import { invitesQueryKey, membersQueryKey, pensionQueryKey } from '@/settings/keys';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';

type InviteRole = 'EDITOR' | 'VIEWER';

export default function Team() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { manage } = useCan();
  const { activePensionId } = useSession();
  const pensionId = activePensionId ?? '';

  const members = useQuery({
    queryKey: membersQueryKey(pensionId),
    queryFn: async () =>
      unwrap(await api.GET('/api/pensions/{pid}/members', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '',
  });
  const pension = useQuery({
    queryKey: pensionQueryKey(pensionId),
    queryFn: async () =>
      unwrap(await api.GET('/api/pensions/{pid}', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '' && manage,
  });

  const [role, setRole] = useState<InviteRole>('EDITOR');
  const queryClient = useQueryClient();
  const invites = useQuery({
    queryKey: invitesQueryKey(pensionId),
    queryFn: async () =>
      unwrap(await api.GET('/api/pensions/{pid}/invites', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '' && manage,
  });
  const refreshInvites = () => queryClient.invalidateQueries({ queryKey: invitesQueryKey(pensionId) });
  const create = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/api/pensions/{pid}/invites', {
          params: { path: { pid: pensionId } },
          body: { role },
        }),
      ),
    onSuccess: refreshInvites,
  });
  const revoke = useMutation({
    mutationFn: async (code: string) =>
      unwrap(
        await api.DELETE('/api/pensions/{pid}/invites/{code}', {
          params: { path: { pid: pensionId, code } },
        }),
      ),
    onSettled: refreshInvites,
  });
  const confirmRevoke = (code: string) =>
    Alert.alert(t('team.revokeTitle'), t('team.revokeMessage', { code }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('team.revoke'), style: 'destructive', onPress: () => revoke.mutate(code) },
    ]);

  const pensionName = pension.data?.name ?? '';
  // Shown in the pension's own timezone, not the phone's.
  const expires = (iso: string) =>
    new Date(iso).toLocaleString('tr-TR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: pension.data?.timezone,
    });

  return (
    <Screen scroll>
      {manage ? (
        <>
          <Text style={{ color: colors.textMuted }}>{t('team.inviteRole')}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['EDITOR', 'VIEWER'] as const).map((r) => (
              <View key={r} style={{ flex: 1 }}>
                <Button
                  title={t(`roles.${r}`)}
                  variant={r === role ? 'primary' : 'secondary'}
                  onPress={() => setRole(r)}
                />
              </View>
            ))}
          </View>
          <Button title={t('team.createInvite')} loading={create.isPending} onPress={() => create.mutate()} />
          {create.isError ? <ErrorText message={errorMessage(create.error, t)} /> : null}
          <Text style={{ color: colors.textMuted }}>{t('team.activeInvites')}</Text>
          {invites.isError ? (
            <>
              <ErrorText message={errorMessage(invites.error, t)} />
              <Button title={t('common.retry')} variant="secondary" onPress={() => void invites.refetch()} />
            </>
          ) : invites.data ? (
            invites.data.length === 0 ? (
              <Text style={{ color: colors.textMuted }}>{t('team.noInvites')}</Text>
            ) : (
              invites.data.map((invite) => (
                <View key={invite.code} style={{ gap: 8 }}>
                  <Text selectable style={{ color: colors.text, fontSize: 28, fontWeight: '700', letterSpacing: 4 }}>
                    {invite.code}
                  </Text>
                  <Text style={{ color: colors.textMuted }}>
                    {invite.role === 'EDITOR' ? t('team.inviteRoleEditor') : t('team.inviteRoleViewer')}
                  </Text>
                  <Text style={{ color: colors.textMuted }}>
                    {t('team.inviteUntil', { date: expires(invite.expiresAt) })}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Button
                        title={t('team.share')}
                        variant="secondary"
                        onPress={() =>
                          void Share.share({
                            message: t('team.inviteShareMessage', { pension: pensionName, code: invite.code }),
                          })
                        }
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button
                        title={t('team.revoke')}
                        variant="danger"
                        loading={revoke.isPending && revoke.variables === invite.code}
                        onPress={() => confirmRevoke(invite.code)}
                      />
                    </View>
                  </View>
                </View>
              ))
            )
          ) : (
            <Text style={{ color: colors.text }}>{t('common.loading')}</Text>
          )}
          {revoke.isError ? <ErrorText message={errorMessage(revoke.error, t)} /> : null}
        </>
      ) : null}
      <Text style={{ color: colors.textMuted }}>{t('team.members')}</Text>
      {members.isError ? (
        <>
          <ErrorText message={errorMessage(members.error, t)} />
          <Button title={t('common.retry')} variant="secondary" onPress={() => void members.refetch()} />
        </>
      ) : members.data ? (
        <View>
          {members.data.map((m) => (
            <ListRow
              key={m.userId}
              title={m.name}
              subtitle={t(`roles.${m.role}`)}
              onPress={
                manage && m.role !== 'OWNER'
                  ? () => router.push({ pathname: '/settings/member/[uid]', params: { uid: m.userId } })
                  : undefined
              }
            />
          ))}
        </View>
      ) : (
        <Text style={{ color: colors.text }}>{t('common.loading')}</Text>
      )}
    </Screen>
  );
}
