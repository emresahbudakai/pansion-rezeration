import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useStructure } from '@/settings/useStructure';
import { BedChooser } from '@/setup/BedChooser';
import { structureQueryKey } from '@/setup/structure';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';

export default function NewRoom() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const structure = useStructure();
  const { pensionId } = structure;

  const [name, setName] = useState('');
  const [beds, setBeds] = useState<number | null>(null);
  // null = the default group (the backend decides).
  const [groupId, setGroupId] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/api/pensions/{pid}/rooms', {
          params: { path: { pid: pensionId } },
          body: { name: name.trim(), beds: beds ?? 1, ...(groupId ? { groupId } : {}) },
        }),
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: structureQueryKey(pensionId) });
      router.back();
    },
  });

  const groups = structure.data?.groups ?? [];
  return (
    <Screen scroll>
      <TextField label={t('settings.roomName')} value={name} onChangeText={setName} maxLength={100} />
      <Text style={{ color: colors.textMuted }}>{t('settings.roomBeds')}</Text>
      <BedChooser selected={beds} onOpenMany={() => setBeds(null)} onChoose={setBeds} />
      {groups.length > 1 ? (
        <>
          <Text style={{ color: colors.textMuted }}>{t('settings.roomGroup')}</Text>
          {groups.map((g) => (
            <Button
              key={g.id}
              title={g.name}
              variant={(groupId ?? groups.find((x) => x.isDefault)?.id) === g.id ? 'primary' : 'secondary'}
              onPress={() => setGroupId(g.isDefault ? null : g.id)}
            />
          ))}
        </>
      ) : null}
      {save.isError ? <ErrorText message={errorMessage(save.error, t)} /> : null}
      <Button
        title={t('common.save')}
        disabled={name.trim() === '' || beds === null}
        loading={save.isPending}
        onPress={() => save.mutate()}
      />
    </Screen>
  );
}
