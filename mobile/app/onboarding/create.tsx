import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { api } from '@/api/client';
import { errorMessage, unwrap } from '@/api/errors';
import { useSession } from '@/session/SessionProvider';
import { COUNTRIES, defaultTimezone } from '@/setup/countries';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/Button';
import { ErrorText } from '@/ui/ErrorText';
import { ListRow } from '@/ui/ListRow';
import { Screen } from '@/ui/Screen';
import { TextField } from '@/ui/TextField';

export default function CreatePension() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const router = useRouter();
  const { refreshMe, selectPension } = useSession();
  const [name, setName] = useState('');
  const [countryCode, setCountryCode] = useState('TR');
  const createdId = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      // Once created, a retry must not POST again (it would create a second pension).
      if (createdId.current === null) {
        const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const pension = unwrap(
          await api.POST('/api/pensions', {
            body: { name: name.trim(), countryCode, timezone: defaultTimezone(countryCode, deviceTz) },
          }),
        );
        createdId.current = pension.id;
      }
      await refreshMe();
      await selectPension(createdId.current);
      // Drop the onboarding screens: back from setup must not offer "create" again (a second pension).
      if (router.canDismiss()) router.dismissAll();
      router.replace('/setup');
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scroll>
      <TextField label={t('onboarding.pensionName')} value={name} onChangeText={setName} maxLength={100} />
      <Text style={{ color: colors.textMuted, fontSize: 14 }}>{t('onboarding.country')}</Text>
      <View>
        {COUNTRIES.map((c) => (
          <ListRow
            key={c.code}
            title={t(c.nameKey)}
            onPress={() => setCountryCode(c.code)}
            right={c.code === countryCode ? <Text style={{ color: colors.primary }}>{t('onboarding.selected')}</Text> : undefined}
          />
        ))}
      </View>
      {error ? <ErrorText message={error} /> : null}
      <Button
        title={t('onboarding.createSubmit')}
        onPress={submit}
        loading={busy}
        disabled={name.trim().length === 0}
      />
    </Screen>
  );
}
