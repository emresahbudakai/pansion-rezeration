import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useStructure } from '@/settings/useStructure';
import { GroupChips } from '@/setup/GroupChips';
import { availablePresets, GROUP_PRESETS, groupNameTaken, normalizeGroupName } from '@/setup/groupNames';
import { structureQueryKey } from '@/setup/structure';
import { type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { ActionBar } from '@/ui/ActionBar';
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
            <Button title={t('common.retry')} variant="secondary" fullWidth onPress={() => void structure.refetch()} />
          </>
        ) : (
          <Text style={[type.body, { color: colors.text }]}>{structure.data ? t('errors.NOT_FOUND') : t('common.loading')}</Text>
        )}
      </Screen>
    );
  }
  const otherNames = (structure.data?.groups ?? []).filter((g) => g.id !== gid).map((g) => g.name);
  return <GroupForm gid={gid} initialName={group.name} otherNames={otherNames} pensionId={structure.pensionId} />;
}

function GroupForm({
  gid,
  initialName,
  otherNames,
  pensionId,
}: {
  gid: string;
  initialName: string;
  otherNames: string[];
  pensionId: string;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const initialPreset = GROUP_PRESETS.includes(normalizeGroupName(initialName)) ? normalizeGroupName(initialName) : null;
  const [preset, setPreset] = useState(initialPreset);
  const [otherOpen, setOtherOpen] = useState(initialPreset === null);
  const [otherName, setOtherName] = useState(initialPreset === null ? initialName : '');
  const name = otherOpen ? normalizeGroupName(otherName) : (preset ?? '');
  const taken = groupNameTaken(name, otherNames);

  const save = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.PATCH('/api/pensions/{pid}/groups/{gid}', {
          params: { path: { pid: pensionId, gid } },
          body: { name },
        }),
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: structureQueryKey(pensionId) });
      router.back();
    },
  });

  return (
    <Screen
      scroll
      bar={
        <ActionBar>
          {save.isError ? <ErrorText message={errorMessage(save.error, t)} /> : null}
          <Button
            title={t('common.save')}
            fullWidth
            disabled={name === '' || name === initialName || taken}
            loading={save.isPending}
            onPress={() => save.mutate()}
          />
        </ActionBar>
      }>
      <GroupChips
        presets={availablePresets(otherNames)}
        selected={preset}
        otherSelected={otherOpen}
        onPreset={(p) => {
          save.reset();
          setPreset(p);
          setOtherOpen(false);
        }}
        onOther={() => {
          save.reset();
          setOtherOpen(true);
        }}
      />
      {otherOpen ? (
        <TextField
          label={t('settings.groupName')}
          value={otherName}
          onChangeText={(v) => {
            save.reset();
            setOtherName(v);
          }}
          maxLength={100}
          error={taken ? t('setup.groupTaken') : undefined}
        />
      ) : null}
    </Screen>
  );
}
