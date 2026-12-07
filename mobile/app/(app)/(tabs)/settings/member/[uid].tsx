import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert, Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useSession } from '@/session/SessionProvider';
import { membersQueryKey } from '@/settings/keys';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';

export default function Member() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { uid } = useLocalSearchParams<{ uid: string }>();
  const { activePensionId } = useSession();
  const pensionId = activePensionId ?? '';

  const members = useQuery({
    queryKey: membersQueryKey(pensionId),
    queryFn: async () =>
      unwrap(await api.GET('/api/pensions/{pid}/members', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '',
  });
  const member = members.data?.find((m) => m.userId === uid);

  const refresh = () => queryClient.invalidateQueries({ queryKey: membersQueryKey(pensionId) });
  const changeRole = useMutation({
    mutationFn: async (role: 'EDITOR' | 'VIEWER') =>
      unwrap(
        await api.PATCH('/api/pensions/{pid}/members/{uid}', {
          params: { path: { pid: pensionId, uid } },
          body: { role },
        }),
      ),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.DELETE('/api/pensions/{pid}/members/{uid}', {
          params: { path: { pid: pensionId, uid } },
        }),
      ),
    onSuccess: async () => {
      await refresh();
      router.back();
    },
  });

  if (!member) {
    return (
      <Screen>
        {members.isError ? (
          <ErrorText message={errorMessage(members.error, t)} />
        ) : (
          <Text style={{ color: colors.text }}>
            {members.data ? t('team.memberNotFound') : t('common.loading')}
          </Text>
        )}
      </Screen>
    );
  }

  const confirmRemove = () =>
    Alert.alert(t('team.removeTitle'), t('team.removeMessage', { name: member.name }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('team.remove'), style: 'destructive', onPress: () => remove.mutate() },
    ]);

  return (
    <Screen scroll>
      <Text style={{ color: colors.text, fontSize: 18, fontWeight: '600' }}>{member.name}</Text>
      {member.role === 'OWNER' ? (
        <Text style={{ color: colors.textMuted }}>{t('team.ownerLocked')}</Text>
      ) : (
        <>
          <Text style={{ color: colors.textMuted }}>{t('team.role')}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['EDITOR', 'VIEWER'] as const).map((r) => (
              <View key={r} style={{ flex: 1 }}>
                <Button
                  title={t(`roles.${r}`)}
                  variant={r === member.role ? 'primary' : 'secondary'}
                  disabled={changeRole.isPending}
                  onPress={() => {
                    if (r !== member.role) changeRole.mutate(r);
                  }}
                />
              </View>
            ))}
          </View>
          {changeRole.isError ? <ErrorText message={errorMessage(changeRole.error, t)} /> : null}
          <Button title={t('team.remove')} variant="danger" loading={remove.isPending} onPress={confirmRemove} />
          {remove.isError ? <ErrorText message={errorMessage(remove.error, t)} /> : null}
        </>
      )}
    </Screen>
  );
}
