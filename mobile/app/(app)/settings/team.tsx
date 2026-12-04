import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share, Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import type { components } from '@/api/schema';
import { useCan, useSession } from '@/session/SessionProvider';
import { membersQueryKey, pensionQueryKey } from '@/settings/keys';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';

type InviteRole = 'EDITOR' | 'VIEWER';
type InviteDto = components['schemas']['InviteDto'];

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
  const [invite, setInvite] = useState<InviteDto | null>(null);
  const create = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/api/pensions/{pid}/invites', {
          params: { path: { pid: pensionId } },
          body: { role },
        }),
      ),
    onSuccess: setInvite,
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
                  onPress={() => {
                    setRole(r);
                    setInvite(null);
                  }}
                />
              </View>
            ))}
          </View>
          <Button title={t('team.createInvite')} loading={create.isPending} onPress={() => create.mutate()} />
          {create.isError ? <ErrorText message={errorMessage(create.error, t)} /> : null}
          {invite ? (
            <View style={{ gap: 8, alignItems: 'center' }}>
              <Text style={{ color: colors.textMuted }}>{t('team.inviteCode')}</Text>
              <Text selectable style={{ color: colors.text, fontSize: 36, fontWeight: '700', letterSpacing: 4 }}>
                {invite.code}
              </Text>
              <Text style={{ color: colors.textMuted }}>
                {t('team.inviteExpires', { date: expires(invite.expiresAt) })}
              </Text>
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
          ) : null}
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
