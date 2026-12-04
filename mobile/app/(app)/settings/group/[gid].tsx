import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useStructure } from '@/settings/useStructure';
import { structureQueryKey } from '@/setup/structure';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';

export default function GroupSettings() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { gid } = useLocalSearchParams<{ gid: string }>();
  const structure = useStructure();
  const group = structure.data?.groups.find((g) => g.id === gid);

  if (!group) {
    return (
      <Screen>
        {structure.isError ? (
          <>
            <ErrorText message={errorMessage(structure.error, t)} />
            <Button title={t('common.retry')} variant="secondary" onPress={() => void structure.refetch()} />
          </>
        ) : (
          <Text style={{ color: colors.text }}>{structure.data ? t('errors.NOT_FOUND') : t('common.loading')}</Text>
        )}
      </Screen>
    );
  }
  return <GroupForm gid={gid} initialName={group.name} pensionId={structure.pensionId} />;
}

function GroupForm({ gid, initialName, pensionId }: { gid: string; initialName: string; pensionId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [name, setName] = useState(initialName);
  const trimmed = name.trim();

  const save = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.PATCH('/api/pensions/{pid}/groups/{gid}', {
          params: { path: { pid: pensionId, gid } },
          body: { name: trimmed },
        }),
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: structureQueryKey(pensionId) });
      router.back();
    },
  });

  return (
    <Screen scroll>
      <TextField label={t('settings.groupName')} value={name} onChangeText={setName} maxLength={100} />
      {save.isError ? <ErrorText message={errorMessage(save.error, t)} /> : null}
      <Button
        title={t('common.save')}
        disabled={trimmed === '' || trimmed === initialName}
        loading={save.isPending}
        onPress={() => save.mutate()}
      />
    </Screen>
  );
}
