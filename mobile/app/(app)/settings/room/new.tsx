import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useStructure } from '@/settings/useStructure';
import { BEDS_MAX } from '@/stays/limits';
import { DEFAULT_BEDS } from '@/setup/setupMachine';
import { structureQueryKey } from '@/setup/structure';
import { bedsLabel } from '@/stays/roomLabel';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { FormCancel } from '@/ui/FormCancel';
import { Screen } from '@/ui/Screen';
import { Stepper } from '@/ui/Stepper';
import { TextField } from '@/ui/TextField';

export default function NewRoom() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const structure = useStructure();
  const { pensionId } = structure;
  const { groupId: presetGroupId } = useLocalSearchParams<{ groupId?: string }>();

  const [name, setName] = useState('');
  const [beds, setBeds] = useState(DEFAULT_BEDS);
  // null = the default group (the backend decides). Until the user picks one, the kat from the route (if any) applies.
  const [picked, setPicked] = useState<string | null | undefined>(undefined);

  const save = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/api/pensions/{pid}/rooms', {
          params: { path: { pid: pensionId } },
          body: { name: name.trim(), beds, ...(groupId ? { groupId } : {}) },
        }),
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: structureQueryKey(pensionId) });
      router.back();
    },
  });

  const groups = structure.data?.groups ?? [];
  const presetId = groups.find((g) => g.id === presetGroupId && !g.isDefault)?.id ?? null;
  const groupId = picked === undefined ? presetId : picked;
  const dirty = name !== '' || beds !== DEFAULT_BEDS || groupId !== presetId;
  return (
    <Screen scroll>
      <FormCancel dirty={dirty} />
      <TextField label={t('settings.roomName')} value={name} onChangeText={setName} maxLength={100} />
      <Text style={{ color: colors.textMuted }}>{t('settings.roomBeds')}</Text>
      <Stepper value={beds} min={1} max={BEDS_MAX} onChange={setBeds} label={t('settings.roomBeds')} format={bedsLabel} />
      {groups.length > 1 ? (
        <>
          <Text style={{ color: colors.textMuted }}>{t('settings.roomGroup')}</Text>
          {groups.map((g) => (
            <Button
              key={g.id}
              title={g.name}
              variant={(groupId ?? groups.find((x) => x.isDefault)?.id) === g.id ? 'primary' : 'secondary'}
              onPress={() => setPicked(g.isDefault ? null : g.id)}
            />
          ))}
        </>
      ) : null}
      {save.isError ? <ErrorText message={errorMessage(save.error, t)} /> : null}
      <Button
        title={t('common.save')}
        disabled={name.trim() === ''}
        loading={save.isPending}
        onPress={() => save.mutate()}
      />
    </Screen>
  );
}
