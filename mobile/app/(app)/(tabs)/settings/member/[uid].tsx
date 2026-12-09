import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useSession } from '@/session/SessionProvider';
import { membersQueryKey } from '@/settings/keys';
import { space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { ChoiceChip } from '@/ui/ChoiceChip';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { SectionHeader } from '@/ui/SectionHeader';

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
          <Text style={[type.body, { color: colors.text }]}>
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
      <View style={styles.header}>
        <Avatar name={member.name} size={52} />
        <View style={styles.headerText}>
          <ScreenHeader title={member.name} />
        </View>
      </View>
      {member.role === 'OWNER' ? (
        <Text style={[type.body, { color: colors.textMuted }]}>{t('team.ownerLocked')}</Text>
      ) : (
        <>
          <SectionHeader title={t('team.role')} />
          <View style={styles.chips}>
            {(['EDITOR', 'VIEWER'] as const).map((r) => (
              <ChoiceChip
                key={r}
                label={t(`roles.${r}`)}
                selected={r === member.role}
                onPress={() => {
                  if (r !== member.role && !changeRole.isPending) changeRole.mutate(r);
                }}
              />
            ))}
          </View>
          {changeRole.isError ? <ErrorText message={errorMessage(changeRole.error, t)} /> : null}
          <Button title={t('team.remove')} variant="danger" fullWidth loading={remove.isPending} onPress={confirmRemove} />
          {remove.isError ? <ErrorText message={errorMessage(remove.error, t)} /> : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headerText: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
