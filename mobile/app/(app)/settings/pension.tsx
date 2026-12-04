import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch, Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import type { components } from '@/api/schema';
import { useSession } from '@/session/SessionProvider';
import { COUNTRIES, defaultTimezone } from '@/setup/countries';
import { pensionQueryKey } from '@/settings/keys';
import { toHHmm } from '@/settings/timeField';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';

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
          <Button title={t('common.retry')} variant="secondary" onPress={() => void pension.refetch()} />
        </>
      ) : (
        <Text style={{ color: colors.text }}>{t('common.loading')}</Text>
      )}
    </Screen>
  );
}

function PensionForm({ pension, pensionId }: { pension: PensionDto; pensionId: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { refreshMe } = useSession();
  const queryClient = useQueryClient();

  const [name, setName] = useState(pension.name);
  const [countryCode, setCountryCode] = useState(pension.countryCode);
  const [timezone, setTimezone] = useState(pension.timezone);
  const [locationUrl, setLocationUrl] = useState(pension.locationUrl ?? '');
  const [morning, setMorning] = useState(pension.morningTime);
  const [evening, setEvening] = useState(pension.eveningTime);
  const [deposit, setDeposit] = useState(pension.depositTracking);

  const morningOk = toHHmm(morning);
  const eveningOk = toHHmm(evening);
  const nameOk = name.trim() !== '';

  const body: UpdatePensionRequest = {};
  if (nameOk && name.trim() !== pension.name) body.name = name.trim();
  if (countryCode !== pension.countryCode) body.countryCode = countryCode;
  if (timezone !== pension.timezone) body.timezone = timezone;
  if (locationUrl.trim() !== (pension.locationUrl ?? '')) body.locationUrl = locationUrl.trim();
  if (morningOk && morningOk !== pension.morningTime) body.morningTime = morningOk;
  if (eveningOk && eveningOk !== pension.eveningTime) body.eveningTime = eveningOk;
  if (deposit !== pension.depositTracking) body.depositTracking = deposit;
  const changed = Object.keys(body).length > 0;
  const valid = nameOk && morningOk !== null && eveningOk !== null;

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

  const country = COUNTRIES.find((c) => c.code === countryCode);
  const chooseCountry = (code: string) => {
    setCountryCode(code);
    if (code === pension.countryCode) setTimezone(pension.timezone);
    else setTimezone(defaultTimezone(code, Intl.DateTimeFormat().resolvedOptions().timeZone));
  };

  return (
    <Screen scroll>
      <TextField
        label={t('settings.pensionName')}
        value={name}
        onChangeText={setName}
        maxLength={100}
        error={nameOk ? undefined : t('settings.nameRequired')}
      />
      <Text style={{ color: colors.textMuted }}>{t('settings.country')}</Text>
      <View style={{ gap: 8 }}>
        {COUNTRIES.map((c) => (
          <Button
            key={c.code}
            title={t(c.nameKey)}
            variant={c.code === countryCode ? 'primary' : 'secondary'}
            onPress={() => chooseCountry(c.code)}
          />
        ))}
      </View>
      {country && country.timezones.length > 1 ? (
        <>
          <Text style={{ color: colors.textMuted }}>{t('settings.timezone')}</Text>
          {country.timezones.map((tz) => (
            <Button
              key={tz}
              title={tz}
              variant={tz === timezone ? 'primary' : 'secondary'}
              onPress={() => setTimezone(tz)}
            />
          ))}
        </>
      ) : null}
      <TextField
        label={t('settings.locationUrl')}
        placeholder={t('settings.locationUrlHint')}
        value={locationUrl}
        onChangeText={setLocationUrl}
        autoCapitalize="none"
        keyboardType="url"
      />
      <TextField
        label={t('settings.morningTime')}
        value={morning}
        onChangeText={setMorning}
        keyboardType="numbers-and-punctuation"
        error={morningOk ? undefined : t('settings.timeInvalid')}
      />
      <TextField
        label={t('settings.eveningTime')}
        value={evening}
        onChangeText={setEvening}
        keyboardType="numbers-and-punctuation"
        error={eveningOk ? undefined : t('settings.timeInvalid')}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text style={{ color: colors.text, fontSize: 16, flex: 1 }}>{t('settings.depositTracking')}</Text>
        <Switch
          accessibilityLabel={t('settings.depositTracking')}
          value={deposit}
          onValueChange={setDeposit}
        />
      </View>
      {save.isError ? <ErrorText message={errorMessage(save.error, t)} /> : null}
      <Button
        title={t('common.save')}
        disabled={!changed || !valid}
        loading={save.isPending}
        onPress={() => save.mutate()}
      />
    </Screen>
  );
}
