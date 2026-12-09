import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useCan, useSession } from '@/session/SessionProvider';
import { invitesQueryKey, membersQueryKey, pensionQueryKey } from '@/settings/keys';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { ActionBar } from '@/ui/ActionBar';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { useConfirm } from '@/ui/Dialog';
import { Card } from '@/ui/Card';
import { ChoiceChip, ChoiceChipGroup } from '@/ui/ChoiceChip';
import { ErrorText } from '@/ui/ErrorText';
import { Icon } from '@/ui/Icon';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/SectionHeader';

type InviteRole = 'EDITOR' | 'VIEWER';

export default function Team() {
  const { t } = useTranslation();
  const confirm = useConfirm();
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
    void confirm({
      title: t('team.revokeTitle'),
      message: t('team.revokeMessage', { code }),
      confirmLabel: t('team.revoke'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    }).then((yes) => {
      if (yes) revoke.mutate(code);
    });

  const pensionName = pension.data?.name ?? '';
  // Shown in the pension's own timezone, not the phone's.
  const expires = (iso: string) =>
    new Date(iso).toLocaleString('tr-TR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: pension.data?.timezone,
    });

  return (
    <Screen
      scroll
      bar={
        manage ? (
          <ActionBar message={create.isError ? errorMessage(create.error, t) : null}>
            <Button title={t('team.createInvite')} fullWidth loading={create.isPending} onPress={() => create.mutate()} />
          </ActionBar>
        ) : null
      }>
      {manage ? (
        <>
          <SectionHeader title={t('team.inviteRole')} />
          <ChoiceChipGroup>
            {(['EDITOR', 'VIEWER'] as const).map((r) => (
              <ChoiceChip key={r} label={t(`roles.${r}`)} selected={r === role} onPress={() => setRole(r)} />
            ))}
          </ChoiceChipGroup>
          <SectionHeader title={t('team.activeInvites')} />
          {invites.isError ? (
            <>
              <ErrorText message={errorMessage(invites.error, t)} />
              <Button title={t('common.retry')} variant="secondary" fullWidth onPress={() => void invites.refetch()} />
            </>
          ) : invites.data ? (
            invites.data.length === 0 ? (
              <Text style={[type.body, { color: colors.textMuted }]}>{t('team.noInvites')}</Text>
            ) : (
              invites.data.map((invite) => (
                <Card key={invite.code} testID="invite-card" style={styles.invite}>
                  <Text selectable style={[type.code, { color: colors.text }]}>
                    {invite.code}
                  </Text>
                  <Text style={[type.body, { color: colors.textMuted }]}>
                    {invite.role === 'EDITOR' ? t('team.inviteRoleEditor') : t('team.inviteRoleViewer')}
                  </Text>
                  <Text style={[type.body, { color: colors.textMuted }]}>
                    {t('team.inviteUntil', { date: expires(invite.expiresAt) })}
                  </Text>
                  <View style={styles.actions}>
                    <View style={styles.action}>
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
                    <View style={styles.action}>
                      <Button
                        title={t('team.revoke')}
                        variant="danger"
                        loading={revoke.isPending && revoke.variables === invite.code}
                        onPress={() => confirmRevoke(invite.code)}
                      />
                    </View>
                  </View>
                </Card>
              ))
            )
          ) : (
            <Text style={[type.body, { color: colors.text }]}>{t('common.loading')}</Text>
          )}
          {revoke.isError ? <ErrorText message={errorMessage(revoke.error, t)} /> : null}
        </>
      ) : null}
      <SectionHeader title={t('team.members')} />
      {members.isError ? (
        <>
          <ErrorText message={errorMessage(members.error, t)} />
          <Button title={t('common.retry')} variant="secondary" fullWidth onPress={() => void members.refetch()} />
        </>
      ) : members.data ? (
        <View style={styles.rows}>
          {members.data.map((m) => (
            <ListRow
              key={m.userId}
              title={m.name}
              subtitle={t(`roles.${m.role}`)}
              left={<Avatar name={m.name} />}
              right={manage && m.role !== 'OWNER' ? <Icon name="chevronRight" /> : undefined}
              onPress={
                manage && m.role !== 'OWNER'
                  ? () => router.push({ pathname: '/settings/member/[uid]', params: { uid: m.userId } })
                  : undefined
              }
            />
          ))}
        </View>
      ) : (
        <Text style={[type.body, { color: colors.text }]}>{t('common.loading')}</Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  invite: { gap: space.sm },
  actions: { flexDirection: 'row', gap: space.sm },
  action: { flex: 1 },
  rows: { gap: space.sm },
});
