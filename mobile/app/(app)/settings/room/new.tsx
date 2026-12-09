import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useStructure } from '@/settings/useStructure';
import { BEDS_MAX } from '@/stays/limits';
import { DEFAULT_BEDS } from '@/setup/setupMachine';
import { structureQueryKey } from '@/setup/structure';
import { bedsLabel } from '@/stays/roomLabel';
import { space } from '@/theme/tokens';
import { ActionBar } from '@/ui/ActionBar';
import { Button } from '@/ui/Button';
import { ChoiceChip } from '@/ui/ChoiceChip';
import { ErrorText } from '@/ui/ErrorText';
import { FormCancel } from '@/ui/FormCancel';
import { Screen } from '@/ui/Screen';
import { SectionHeader } from '@/ui/SectionHeader';
import { Stepper } from '@/ui/Stepper';
import { TextField } from '@/ui/TextField';

export default function NewRoom() {
  const { t } = useTranslation();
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
    <Screen
      scroll
      bar={
        <ActionBar>
          {save.isError ? <ErrorText message={errorMessage(save.error, t)} /> : null}
          <Button
            title={t('common.save')}
            fullWidth
            disabled={name.trim() === ''}
            loading={save.isPending}
            onPress={() => save.mutate()}
          />
        </ActionBar>
      }>
      <FormCancel dirty={dirty} />
      <TextField label={t('settings.roomName')} value={name} onChangeText={setName} maxLength={100} />
      <SectionHeader title={t('settings.roomBeds')} />
      <Stepper value={beds} min={1} max={BEDS_MAX} onChange={setBeds} label={t('settings.roomBeds')} format={bedsLabel} />
      {groups.length > 1 ? (
        <>
          <SectionHeader title={t('settings.roomGroup')} />
          <View style={styles.chips}>
            {groups.map((g) => (
              <ChoiceChip
                key={g.id}
                label={g.name}
                selected={(groupId ?? groups.find((x) => x.isDefault)?.id) === g.id}
                onPress={() => setPicked(g.isDefault ? null : g.id)}
              />
            ))}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
