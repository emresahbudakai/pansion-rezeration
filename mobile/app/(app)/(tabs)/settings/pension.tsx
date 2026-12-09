import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import type { components } from '@/api/schema';
import { useSession } from '@/session/SessionProvider';
import { pensionQueryKey } from '@/settings/keys';
import { type } from '@/theme/tokens';
import { useTheme } from '@/theme/useTheme';
import { ActionBar } from '@/ui/ActionBar';
import { Button } from '@/ui/Button';
import { Checkbox } from '@/ui/Checkbox';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';
import { TimeField } from '@/ui/TimeField';

type PensionDto = components['schemas']['PensionDto'];
type UpdatePensionRequest = components['schemas']['UpdatePensionRequest'];

export default function PensionSettings() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { activePensionId } = useSession();
  const pensionId = activePensionId ?? '';
  const pension = useQuery({
    queryKey: pensionQueryKey(pensionId),
    queryFn: async () =>
      unwrap(await api.GET('/api/pensions/{pid}', { params: { path: { pid: pensionId } } })),
    enabled: pensionId !== '',
  });

  if (pension.data) return <PensionForm pension={pension.data} pensionId={pensionId} />;
  return (
    <Screen>
      {pension.isError ? (
        <>
          <ErrorText message={errorMessage(pension.error, t)} />
          <Button title={t('common.retry')} variant="secondary" fullWidth onPress={() => void pension.refetch()} />
        </>
      ) : (
        <Text style={[type.body, { color: colors.text }]}>{t('common.loading')}</Text>
      )}
    </Screen>
  );
}

function PensionForm({ pension, pensionId }: { pension: PensionDto; pensionId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { refreshMe } = useSession();
  const queryClient = useQueryClient();

  const [name, setName] = useState(pension.name);
  const [locationUrl, setLocationUrl] = useState(pension.locationUrl ?? '');
  const [morning, setMorning] = useState(pension.morningTime);
  const [evening, setEvening] = useState(pension.eveningTime);
  const [deposit, setDeposit] = useState(pension.depositTracking);

  const nameOk = name.trim() !== '';

  const body: UpdatePensionRequest = {};
  if (nameOk && name.trim() !== pension.name) body.name = name.trim();
  if (locationUrl.trim() !== (pension.locationUrl ?? '')) body.locationUrl = locationUrl.trim();
  if (morning !== pension.morningTime) body.morningTime = morning;
  if (evening !== pension.eveningTime) body.eveningTime = evening;
  if (deposit !== pension.depositTracking) body.depositTracking = deposit;
  const changed = Object.keys(body).length > 0;
  const valid = nameOk;

  const save = useMutation({
    mutationFn: async () =>
      unwrap(
        await api.PATCH('/api/pensions/{pid}', { params: { path: { pid: pensionId } }, body }),
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: pensionQueryKey(pensionId) });
      // The save itself succeeded; a failed name refresh must not look like a save failure.
      try {
        await refreshMe();
      } catch {}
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
            disabled={!changed || !valid}
            loading={save.isPending}
            onPress={() => save.mutate()}
          />
        </ActionBar>
      }>
      <TextField
        label={t('settings.pensionName')}
        value={name}
        onChangeText={setName}
        maxLength={100}
        error={nameOk ? undefined : t('settings.nameRequired')}
      />
      <TextField
        label={t('settings.locationUrl')}
        placeholder={t('settings.locationUrlHint')}
        value={locationUrl}
        onChangeText={setLocationUrl}
        autoCapitalize="none"
        keyboardType="url"
      />
      <TimeField label={t('settings.morningTime')} value={morning} onChange={setMorning} />
      <TimeField label={t('settings.eveningTime')} value={evening} onChange={setEvening} />
      <Checkbox label={t('settings.depositTracking')} checked={deposit} onPress={() => setDeposit(!deposit)} />
    </Screen>
  );
}
