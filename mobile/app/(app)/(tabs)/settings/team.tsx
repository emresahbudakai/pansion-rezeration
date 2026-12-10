import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useCan, useSession } from '@/session/SessionProvider';
import { inviteDaysLeft } from '@/settings/inviteDays';
import { invitesQueryKey, membersQueryKey } from '@/settings/keys';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { ActionBar } from '@/ui/ActionBar';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { ChoiceChip, ChoiceChipGroup } from '@/ui/ChoiceChip';
import { ErrorText } from '@/ui/ErrorText';
import { Icon } from '@/ui/Icon';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/SectionHeader';
import { Sheet } from '@/ui/Sheet';
import { TextField } from '@/ui/TextField';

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
  const queryClient = useQueryClient();
  const invites = useQuery({
    queryKey: invitesQueryKey(pensionId),
    queryFn: async () =>
      unwrap(await api.GET('/api/pensions/{pid}/invites', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '' && manage,
  });
  const [creating, setCreating] = useState(false);
  const create = useMutation({
    mutationFn: async ({ role, name }: { role: InviteRole; name: string }) =>
      unwrap(
        await api.POST('/api/pensions/{pid}/invites', {
          params: { path: { pid: pensionId } },
          body: { role, name },
        }),
      ),
    onSuccess: async (invite) => {
      await queryClient.invalidateQueries({ queryKey: invitesQueryKey(pensionId) });
      setCreating(false);
      router.push({ pathname: '/settings/invite/[iid]', params: { iid: invite.code } });
    },
  });

  return (
    <Screen scroll>
      {manage ? (
        <>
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
              <View style={styles.rows}>
                {invites.data.map((invite) => (
                  <ListRow
                    key={invite.code}
                    title={invite.name ?? t('team.unnamed')}
                    subtitle={t('team.daysLeft', { days: inviteDaysLeft(invite.expiresAt) })}
                    right={<Icon name="chevronRight" />}
                    onPress={() => router.push({ pathname: '/settings/invite/[iid]', params: { iid: invite.code } })}
                  />
                ))}
              </View>
            )
          ) : (
            <Text style={[type.body, { color: colors.text }]}>{t('common.loading')}</Text>
          )}
          <ActionBar>
            <Button
              title={t('team.createInvite')}
              fullWidth
              onPress={() => {
                create.reset();
                setCreating(true);
              }}
            />
          </ActionBar>
          <Sheet visible={creating} onClose={() => setCreating(false)}>
            {/* Mounted per opening, so it starts empty every time. */}
            {creating ? (
              <InviteForm
                busy={create.isPending}
                error={create.isError ? errorMessage(create.error, t) : null}
                onCreate={(role, name) => create.mutate({ role, name })}
                onClose={() => setCreating(false)}
              />
            ) : null}
          </Sheet>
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

/** Small bottom window: who the invite is for, and the role. */
type InviteFormProps = {
  busy: boolean;
  error: string | null;
  onCreate: (role: InviteRole, name: string) => void;
  onClose: () => void;
};

function InviteForm({ busy, error, onCreate, onClose }: InviteFormProps) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [role, setRole] = useState<InviteRole>('EDITOR');
  const trimmed = name.trim();
  return (
    <>
      <TextField label={t('team.inviteFor')} value={name} onChangeText={setName} maxLength={60} autoFocus />
      <SectionHeader title={t('team.inviteRole')} />
      <ChoiceChipGroup>
        {(['EDITOR', 'VIEWER'] as const).map((r) => (
          <ChoiceChip key={r} label={t(`roles.${r}`)} selected={r === role} fill onPress={() => setRole(r)} />
        ))}
      </ChoiceChipGroup>
      {error ? <ErrorText message={error} /> : null}
      <Button title={t('team.createInvite')} fullWidth loading={busy} disabled={trimmed === ''} onPress={() => onCreate(role, trimmed)} />
      <Button title={t('common.cancel')} variant="quiet" fullWidth onPress={onClose} />
    </>
  );
}

const styles = StyleSheet.create({
  rows: { gap: space.sm },
});
